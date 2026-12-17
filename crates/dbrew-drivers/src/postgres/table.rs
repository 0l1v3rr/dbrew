use std::collections::BTreeMap;
use std::fmt::Write;

use dbrew_core::{ReadOnlyReason, RowChange, TableColumn, TablePage, TableQuery, TableRow};
use sqlx::{AssertSqlSafe, PgConnection, PgPool, Row};

use super::{condition, data_kind};
use crate::DriverError;

const RELATION: &str = "SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS ident, \
            c.relkind IN ('v', 'm') AS is_view, \
            CASE WHEN c.relkind <> 'v' AND c.reltuples >= 0 THEN c.reltuples::float8 END AS estimate, \
            has_table_privilege(c.oid, 'INSERT') AND has_table_privilege(c.oid, 'UPDATE') \
              AND has_table_privilege(c.oid, 'DELETE') AND NOT pg_is_in_recovery() \
              AND NOT current_setting('default_transaction_read_only')::bool AS writable \
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace \
     WHERE c.oid = to_regclass($1)";

// `cast_type` is the bare type name, without length or precision: a cast to character(2) cuts a
// longer value off silently, while assigning it to the column fails as it should.
const COLUMNS: &str = "SELECT a.attname::text AS name, quote_ident(a.attname) AS ident, \
            format_type(a.atttypid, a.atttypmod) AS data_type, \
            quote_ident(tn.nspname) || '.' || quote_ident(t.typname) AS cast_type, \
            t.typcategory::text AS category, t.typname::text AS type_name, \
            NOT a.attnotnull AS nullable, \
            a.atthasdef OR a.attidentity <> '' AS has_default, \
            a.attgenerated <> '' OR a.attidentity = 'a' AS generated, \
            (SELECT array_position(k.conkey, a.attnum) FROM pg_constraint k \
              WHERE k.conrelid = a.attrelid AND k.contype = 'p') AS key_position, \
            EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = a.attrelid \
              AND k.contype = 'f' AND a.attnum = ANY (k.conkey)) AS foreign_key \
     FROM pg_attribute a \
     JOIN pg_type t ON t.oid = a.atttypid \
     JOIN pg_namespace tn ON tn.oid = t.typnamespace \
     WHERE a.attrelid = to_regclass($1) AND a.attnum > 0 AND NOT a.attisdropped \
     ORDER BY a.attnum";

#[derive(sqlx::FromRow)]
struct RelationRow {
    ident: String,
    is_view: bool,
    estimate: Option<f64>,
    writable: bool,
}

#[derive(sqlx::FromRow)]
struct ColumnRow {
    name: String,
    ident: String,
    data_type: String,
    cast_type: String,
    category: String,
    type_name: String,
    nullable: bool,
    has_default: bool,
    generated: bool,
    key_position: Option<i32>,
    foreign_key: bool,
}

struct Relation {
    row: RelationRow,
    columns: Vec<ColumnRow>,
}

struct Statement<'a> {
    sql: String,
    values: Vec<Option<&'a str>>,
    one_row: bool,
}

impl Relation {
    async fn load(connection: &mut PgConnection, table: &str) -> Result<Self, DriverError> {
        let row: Option<RelationRow> = sqlx::query_as(RELATION)
            .bind(table)
            .fetch_optional(&mut *connection)
            .await?;
        let row = row.ok_or_else(|| DriverError::UnknownTable(table.to_owned()))?;
        let columns = sqlx::query_as(COLUMNS)
            .bind(table)
            .fetch_all(&mut *connection)
            .await?;
        Ok(Self { row, columns })
    }

    fn column(&self, name: &str) -> Result<&ColumnRow, DriverError> {
        self.columns
            .iter()
            .find(|column| column.name == name)
            .ok_or_else(|| DriverError::UnknownColumn(name.to_owned()))
    }

    fn key(&self) -> Vec<&ColumnRow> {
        let mut key: Vec<_> = self
            .columns
            .iter()
            .filter(|column| column.key_position.is_some())
            .collect();
        key.sort_by_key(|column| column.key_position);
        key
    }

    fn read_only(&self) -> Option<ReadOnlyReason> {
        if self.row.is_view {
            Some(ReadOnlyReason::View)
        } else if !self.row.writable {
            Some(ReadOnlyReason::NoPermission)
        } else if self.key().is_empty() {
            Some(ReadOnlyReason::NoPrimaryKey)
        } else {
            None
        }
    }

    fn selected(&self, query: &TableQuery) -> Result<Vec<&ColumnRow>, DriverError> {
        match &query.columns {
            Some(names) => names.iter().map(|name| self.column(name)).collect(),
            None => Ok(self.columns.iter().collect()),
        }
    }

    /// The rows of the query: the selected columns, then the key columns, all as text. Without
    /// a sort the rows come in key order, so they stay where they are after an edit. The sort
    /// names the table, or it would order by the text of the selected value.
    fn select(&self, query: &TableQuery) -> Result<String, DriverError> {
        let key = self.key();
        let values: Vec<_> = self
            .selected(query)?
            .into_iter()
            .chain(key.iter().copied())
            .map(|column| format!("{}::text", column.ident))
            .collect();
        let mut sql = format!("SELECT {} FROM {}", values.join(", "), self.row.ident);
        if !query.filter.trim().is_empty() {
            let _ = write!(sql, " WHERE ({})", query.filter);
        }
        let table = &self.row.ident;
        let order = if query.sort.is_empty() {
            key.iter()
                .map(|column| format!("{table}.{}", column.ident))
                .collect()
        } else {
            query
                .sort
                .iter()
                .map(|sort| {
                    let column = &self.column(&sort.column)?.ident;
                    let direction = if sort.descending { "DESC" } else { "ASC" };
                    Ok(format!("{table}.{column} {direction}"))
                })
                .collect::<Result<Vec<_>, DriverError>>()?
        };
        if !order.is_empty() {
            let _ = write!(sql, " ORDER BY {}", order.join(", "));
        }
        let _ = write!(
            sql,
            " LIMIT {} OFFSET {}",
            u64::from(query.limit) + 1,
            query.offset
        );
        Ok(sql)
    }

    fn assignments<'a>(
        &self,
        values: &'a BTreeMap<String, Option<String>>,
        statement: &mut Statement<'a>,
    ) -> Result<Vec<(String, String)>, DriverError> {
        values
            .iter()
            .map(|(name, value)| {
                let column = self.column(name)?;
                statement.values.push(value.as_deref());
                let placeholder = format!("${}::{}", statement.values.len(), column.cast_type);
                Ok((column.ident.clone(), placeholder))
            })
            .collect()
    }

    fn row_condition<'a>(
        &self,
        key: &'a [String],
        statement: &mut Statement<'a>,
    ) -> Result<String, DriverError> {
        let columns = self.key();
        if columns.is_empty() || columns.len() != key.len() {
            return Err(DriverError::InvalidChange(
                "the row key does not match the primary key of the table",
            ));
        }
        let conditions: Vec<_> = columns
            .iter()
            .zip(key)
            .map(|(column, value)| {
                statement.values.push(Some(value));
                format!(
                    "{} = ${}::{}",
                    column.ident,
                    statement.values.len(),
                    column.cast_type
                )
            })
            .collect();
        Ok(conditions.join(" AND "))
    }

    fn statement<'a>(&self, change: &'a RowChange) -> Result<Statement<'a>, DriverError> {
        let table = &self.row.ident;
        let mut statement = Statement {
            sql: String::new(),
            values: Vec::new(),
            one_row: true,
        };
        statement.sql = match change {
            RowChange::Insert { values } if values.is_empty() => {
                statement.one_row = false;
                format!("INSERT INTO {table} DEFAULT VALUES")
            }
            RowChange::Insert { values } => {
                statement.one_row = false;
                let (columns, placeholders): (Vec<_>, Vec<_>) = self
                    .assignments(values, &mut statement)?
                    .into_iter()
                    .unzip();
                format!(
                    "INSERT INTO {table} ({}) VALUES ({})",
                    columns.join(", "),
                    placeholders.join(", ")
                )
            }
            RowChange::Update { key, values } => {
                if values.is_empty() {
                    return Err(DriverError::InvalidChange("an update without values"));
                }
                let assignments: Vec<_> = self
                    .assignments(values, &mut statement)?
                    .into_iter()
                    .map(|(column, placeholder)| format!("{column} = {placeholder}"))
                    .collect();
                let condition = self.row_condition(key, &mut statement)?;
                format!(
                    "UPDATE {table} SET {} WHERE {condition}",
                    assignments.join(", ")
                )
            }
            RowChange::Delete { key } => {
                let condition = self.row_condition(key, &mut statement)?;
                format!("DELETE FROM {table} WHERE {condition}")
            }
        };
        Ok(statement)
    }
}

fn table_column(row: &ColumnRow) -> TableColumn {
    TableColumn {
        name: row.name.clone(),
        ident: row.ident.clone(),
        data_type: row.data_type.clone(),
        kind: data_kind(&row.category, &row.type_name),
        primary_key: row.key_position.is_some(),
        foreign_key: row.foreign_key,
        nullable: row.nullable,
        has_default: row.has_default,
        generated: row.generated,
    }
}

/// Loads one page of a table in a read-only transaction, so a filter cannot change anything.
pub(super) async fn page(
    pool: &PgPool,
    table: &str,
    query: &TableQuery,
) -> Result<TablePage, DriverError> {
    condition::check(&query.filter)?;
    let mut transaction = pool.begin_with("BEGIN READ ONLY").await?;
    let relation = Relation::load(&mut transaction, table).await?;
    let selected = relation.selected(query)?.len();
    let key = relation.key().len();
    let fetched = sqlx::query(AssertSqlSafe(relation.select(query)?))
        .fetch_all(&mut *transaction)
        .await?;
    transaction.commit().await?;

    let limit = usize::try_from(query.limit).unwrap_or(usize::MAX);
    let rows = fetched
        .iter()
        .take(limit)
        .map(|row| {
            Ok(TableRow {
                values: (0..selected)
                    .map(|index| row.try_get(index))
                    .collect::<Result<_, _>>()?,
                key: (selected..selected + key)
                    .map(|index| row.try_get(index))
                    .collect::<Result<_, _>>()?,
            })
        })
        .collect::<Result<_, sqlx::Error>>()?;
    Ok(TablePage {
        columns: relation.columns.iter().map(table_column).collect(),
        rows,
        has_more: fetched.len() > limit,
        estimated_rows: relation.row.estimate,
        read_only: relation.read_only(),
    })
}

/// Applies the changes in one transaction. An update or delete that does not hit exactly one
/// row undoes everything: the row was changed or removed by someone else.
pub(super) async fn apply(
    pool: &PgPool,
    table: &str,
    changes: &[RowChange],
) -> Result<(), DriverError> {
    let mut transaction = pool.begin().await?;
    let relation = Relation::load(&mut transaction, table).await?;
    for change in changes {
        let statement = relation.statement(change)?;
        let mut query = sqlx::query(AssertSqlSafe(statement.sql));
        for value in statement.values {
            query = query.bind(value);
        }
        let done = query.execute(&mut *transaction).await?;
        if statement.one_row && done.rows_affected() != 1 {
            return Err(DriverError::RowNotFound);
        }
    }
    transaction.commit().await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use dbrew_core::TableSort;

    use super::*;

    fn column(name: &str, cast_type: &str, key_position: Option<i32>) -> ColumnRow {
        ColumnRow {
            name: name.to_owned(),
            ident: format!("\"{name}\""),
            data_type: cast_type.to_owned(),
            cast_type: cast_type.to_owned(),
            category: "S".to_owned(),
            type_name: cast_type.to_owned(),
            nullable: true,
            has_default: false,
            generated: false,
            key_position,
            foreign_key: false,
        }
    }

    fn relation(columns: Vec<ColumnRow>) -> Relation {
        Relation {
            row: RelationRow {
                ident: "public.\"order items\"".to_owned(),
                is_view: false,
                estimate: None,
                writable: true,
            },
            columns,
        }
    }

    fn order_items() -> Relation {
        relation(vec![
            column("order_id", "bigint", Some(1)),
            column("line", "integer", Some(2)),
            column("note", "text", None),
        ])
    }

    fn query() -> TableQuery {
        TableQuery {
            columns: None,
            filter: String::new(),
            sort: Vec::new(),
            limit: 500,
            offset: 0,
        }
    }

    fn values(entries: &[(&str, Option<&str>)]) -> BTreeMap<String, Option<String>> {
        entries
            .iter()
            .map(|(name, value)| ((*name).to_owned(), value.map(str::to_owned)))
            .collect()
    }

    fn key(values: &[&str]) -> Vec<String> {
        values.iter().map(|value| (*value).to_owned()).collect()
    }

    #[test]
    fn selects_every_column_as_text_then_the_key_in_key_order() {
        let sql = order_items().select(&query()).unwrap();

        assert_eq!(
            sql,
            "SELECT \"order_id\"::text, \"line\"::text, \"note\"::text, \"order_id\"::text, \
             \"line\"::text FROM public.\"order items\" \
             ORDER BY public.\"order items\".\"order_id\", public.\"order items\".\"line\" \
             LIMIT 501 OFFSET 0"
        );
    }

    #[test]
    fn selects_the_asked_columns_with_the_filter_sort_and_page() {
        let query = TableQuery {
            columns: Some(vec!["note".to_owned()]),
            filter: "line > 1 OR note IS NULL".to_owned(),
            sort: vec![
                TableSort {
                    column: "note".to_owned(),
                    descending: true,
                },
                TableSort {
                    column: "line".to_owned(),
                    descending: false,
                },
            ],
            limit: 100,
            offset: 200,
        };

        let sql = order_items().select(&query).unwrap();

        assert_eq!(
            sql,
            "SELECT \"note\"::text, \"order_id\"::text, \"line\"::text \
             FROM public.\"order items\" WHERE (line > 1 OR note IS NULL) \
             ORDER BY public.\"order items\".\"note\" DESC, \
             public.\"order items\".\"line\" ASC LIMIT 101 OFFSET 200"
        );
    }

    #[test]
    fn leaves_the_rows_unordered_without_a_key_or_a_sort() {
        let sql = relation(vec![column("note", "text", None)])
            .select(&query())
            .unwrap();

        assert_eq!(
            sql,
            "SELECT \"note\"::text FROM public.\"order items\" LIMIT 501 OFFSET 0"
        );
    }

    #[test]
    fn refuses_a_column_the_table_does_not_have() {
        let query = TableQuery {
            sort: vec![TableSort {
                column: "missing".to_owned(),
                descending: false,
            }],
            ..query()
        };

        let error = order_items().select(&query).unwrap_err();

        assert_eq!(error, DriverError::UnknownColumn("missing".to_owned()));
    }

    #[test]
    fn updates_one_row_by_its_whole_key_with_typed_values() {
        let change = RowChange::Update {
            key: key(&["7", "2"]),
            values: values(&[("note", None), ("line", Some("3"))]),
        };

        let relation = order_items();
        let statement = relation.statement(&change).unwrap();

        assert_eq!(
            (statement.sql.as_str(), statement.values, statement.one_row),
            (
                "UPDATE public.\"order items\" SET \"line\" = $1::integer, \"note\" = $2::text \
                 WHERE \"order_id\" = $3::bigint AND \"line\" = $4::integer",
                vec![Some("3"), None, Some("7"), Some("2")],
                true
            )
        );
    }

    #[test]
    fn inserts_only_the_given_columns() {
        let change = RowChange::Insert {
            values: values(&[("order_id", Some("7")), ("note", Some("O'Brien"))]),
        };

        let relation = order_items();
        let statement = relation.statement(&change).unwrap();

        assert_eq!(
            (statement.sql.as_str(), statement.values),
            (
                "INSERT INTO public.\"order items\" (\"note\", \"order_id\") \
                 VALUES ($1::text, $2::bigint)",
                vec![Some("O'Brien"), Some("7")]
            )
        );
    }

    #[test]
    fn inserts_a_row_of_defaults_when_no_value_is_given() {
        let change = RowChange::Insert {
            values: BTreeMap::new(),
        };

        let relation = order_items();
        let statement = relation.statement(&change).unwrap();

        assert_eq!(
            statement.sql,
            "INSERT INTO public.\"order items\" DEFAULT VALUES"
        );
    }

    #[test]
    fn deletes_one_row_by_its_key() {
        let change = RowChange::Delete {
            key: key(&["7", "2"]),
        };

        let relation = order_items();
        let statement = relation.statement(&change).unwrap();

        assert_eq!(
            (statement.sql.as_str(), statement.values),
            (
                "DELETE FROM public.\"order items\" \
                 WHERE \"order_id\" = $1::bigint AND \"line\" = $2::integer",
                vec![Some("7"), Some("2")]
            )
        );
    }

    #[test]
    fn refuses_a_key_that_does_not_cover_the_primary_key() {
        let change = RowChange::Delete { key: key(&["7"]) };

        let relation = order_items();
        let error = relation.statement(&change).err();

        assert!(matches!(error, Some(DriverError::InvalidChange(_))));
    }

    #[test]
    fn says_why_a_table_is_read_only() {
        let mut view = order_items();
        view.row.is_view = true;
        let mut forbidden = order_items();
        forbidden.row.writable = false;
        let keyless = relation(vec![column("note", "text", None)]);

        let reasons = [&view, &forbidden, &keyless, &order_items()].map(Relation::read_only);

        assert_eq!(
            reasons,
            [
                Some(ReadOnlyReason::View),
                Some(ReadOnlyReason::NoPermission),
                Some(ReadOnlyReason::NoPrimaryKey),
                None
            ]
        );
    }
}
