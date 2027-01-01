use dbrew_core::{DataKind, RowChange, TablePage, TableQuery};
use sqlx::{AssertSqlSafe, PgConnection, PgPool, Row};

use super::structure::DDL;
use super::{DIALECT, data_kind};
use crate::DriverError;
use crate::sql::{self, Bind, Column, Relation};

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
              AND k.contype = 'f' AND a.attnum = ANY (k.conkey)) AS foreign_key, \
            ARRAY(SELECT e.enumlabel::text FROM pg_enum e \
                  WHERE e.enumtypid IN (t.oid, t.typbasetype) ORDER BY e.enumsortorder) AS labels \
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
    labels: Vec<String>,
}

/// Every value is read as `::text` and written as text cast to the column's type.
fn column(row: ColumnRow) -> Column {
    let kind = data_kind(&row.category, &row.type_name);
    let values = if kind == DataKind::Bool {
        Some(vec!["true".to_owned(), "false".to_owned()])
    } else {
        Some(row.labels).filter(|labels| !labels.is_empty())
    };
    let cast = Bind::new("", format!("::{}", row.cast_type));
    Column {
        read: format!("{}::text", row.ident),
        write: cast.clone(),
        find: cast,
        encode: Column::as_text,
        kind,
        values,
        key_position: row.key_position.map(i64::from),
        name: row.name,
        ident: row.ident,
        data_type: row.data_type,
        nullable: row.nullable,
        has_default: row.has_default,
        generated: row.generated,
        foreign_key: row.foreign_key,
    }
}

async fn load(connection: &mut PgConnection, table: &str) -> Result<Relation, DriverError> {
    let row: Option<RelationRow> = sqlx::query_as(RELATION)
        .bind(table)
        .fetch_optional(&mut *connection)
        .await?;
    let row = row.ok_or_else(|| DriverError::UnknownTable(table.to_owned()))?;
    let columns: Vec<ColumnRow> = sqlx::query_as(COLUMNS)
        .bind(table)
        .fetch_all(&mut *connection)
        .await?;
    Ok(Relation {
        ident: row.ident,
        is_view: row.is_view,
        writable: row.writable,
        estimate: row.estimate,
        columns: columns.into_iter().map(column).collect(),
    })
}

/// Loads one page of a table in a read-only transaction, so a filter cannot change anything.
pub(super) async fn page(
    pool: &PgPool,
    table: &str,
    query: &TableQuery,
) -> Result<TablePage, DriverError> {
    sql::check_filter(&query.filter, &DIALECT)?;
    let mut transaction = pool.begin_with("BEGIN READ ONLY").await?;
    let relation = load(&mut transaction, table).await?;
    let fetched = sqlx::query(AssertSqlSafe(relation.select(query)?))
        .fetch_all(&mut *transaction)
        .await?;
    transaction.commit().await?;
    let rows = fetched
        .iter()
        .map(|row| (0..row.len()).map(|index| row.try_get(index)).collect())
        .collect::<Result<_, sqlx::Error>>()?;
    relation.page(query, rows)
}

pub(super) async fn changes_sql(
    pool: &PgPool,
    table: &str,
    changes: &[RowChange],
) -> Result<String, DriverError> {
    let mut connection = pool.acquire().await?;
    load(&mut connection, table)
        .await?
        .changes_sql(&DIALECT, |text| DDL.literal(text), changes)
}

/// Applies the changes in one transaction. An update or delete that does not hit exactly one
/// row undoes everything: the row was changed or removed by someone else.
pub(super) async fn apply(
    pool: &PgPool,
    table: &str,
    changes: &[RowChange],
) -> Result<(), DriverError> {
    let mut transaction = pool.begin().await?;
    let relation = load(&mut transaction, table).await?;
    for change in changes {
        let statement = relation.statement(&DIALECT, change)?;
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
    use std::collections::BTreeMap;

    use super::*;

    fn column_row(name: &str, cast_type: &str, key_position: Option<i32>) -> ColumnRow {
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
            labels: Vec::new(),
        }
    }

    fn order_items() -> Relation {
        Relation {
            ident: "public.\"order items\"".to_owned(),
            is_view: false,
            writable: true,
            estimate: None,
            columns: vec![
                column(column_row("order_id", "bigint", Some(1))),
                column(column_row("note", "text", None)),
            ],
        }
    }

    #[test]
    fn reads_every_value_as_text() {
        let query = dbrew_core::TableQuery {
            columns: None,
            filter: String::new(),
            sort: Vec::new(),
            limit: 10,
            offset: 0,
        };

        let sql = order_items().select(&query).unwrap();

        assert_eq!(
            sql,
            "SELECT \"order_id\"::text, \"note\"::text, \"order_id\"::text \
             FROM public.\"order items\" ORDER BY public.\"order items\".\"order_id\" \
             LIMIT 11 OFFSET 0"
        );
    }

    #[test]
    fn writes_numbered_values_cast_to_the_column_type() {
        let change = RowChange::Update {
            key: vec!["7".to_owned()],
            values: BTreeMap::from([("note".to_owned(), Some("hi".to_owned()))]),
        };

        let relation = order_items();
        let statement = relation.statement(&DIALECT, &change).unwrap();

        assert_eq!(
            statement.sql,
            "UPDATE public.\"order items\" SET \"note\" = $1::text \
             WHERE \"order_id\" = $2::bigint"
        );
    }
}
