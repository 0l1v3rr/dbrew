use std::collections::BTreeMap;
use std::fmt::Write;

use dbrew_core::{
    DataKind, ReadOnlyReason, RowChange, TableColumn, TablePage, TableQuery, TableRow,
};

use super::Dialect;
use crate::DriverError;

/// SQL around a bound value, such as `UNHEX(` and `)` or `` and `::integer`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Bind {
    pub before: String,
    pub after: String,
}

impl Bind {
    pub(crate) fn new(before: impl Into<String>, after: impl Into<String>) -> Self {
        Self {
            before: before.into(),
            after: after.into(),
        }
    }

    fn around(&self, placeholder: &str) -> String {
        format!("{}{placeholder}{}", self.before, self.after)
    }
}

/// Turns the text of the grid into the text a placeholder takes, or says why it cannot.
pub(crate) type Encode = fn(&str) -> Result<&str, DriverError>;

/// A column of a table, with the SQL that moves its values as text (D-035).
pub(crate) struct Column {
    pub name: String,
    pub ident: String,
    pub data_type: String,
    pub kind: DataKind,
    pub nullable: bool,
    pub has_default: bool,
    pub generated: bool,
    pub key_position: Option<i64>,
    pub foreign_key: bool,
    /// The labels of an enum, or how the engine writes true and false.
    pub values: Option<Vec<String>>,
    /// The SQL that reads the value as text.
    pub read: String,
    /// How a value is written.
    pub write: Bind,
    /// How a row is found by its value in the primary key.
    pub find: Bind,
    pub encode: Encode,
}

impl Column {
    pub(crate) fn as_text(text: &str) -> Result<&str, DriverError> {
        Ok(text)
    }
}

/// A table or view, as much as a page and the row changes need to know of it.
pub(crate) struct Relation {
    pub ident: String,
    pub is_view: bool,
    pub writable: bool,
    pub estimate: Option<f64>,
    pub columns: Vec<Column>,
}

/// A row change as SQL with its values, to bind in order.
pub(crate) struct Statement<'a> {
    pub sql: String,
    pub values: Vec<Option<&'a str>>,
    /// An update or a delete, which must hit exactly one row.
    pub one_row: bool,
}

/// Writes a value into a statement: as a placeholder, or as the value itself.
type WriteValue<'w, 'a> = dyn FnMut(Option<&'a str>) -> String + 'w;

impl Relation {
    fn column(&self, name: &str) -> Result<&Column, DriverError> {
        self.columns
            .iter()
            .find(|column| column.name == name)
            .ok_or_else(|| DriverError::UnknownColumn(name.to_owned()))
    }

    fn key(&self) -> Vec<&Column> {
        let mut key: Vec<_> = self
            .columns
            .iter()
            .filter(|column| column.key_position.is_some())
            .collect();
        key.sort_by_key(|column| column.key_position);
        key
    }

    fn read_only(&self) -> Option<ReadOnlyReason> {
        if self.is_view {
            Some(ReadOnlyReason::View)
        } else if !self.writable {
            Some(ReadOnlyReason::NoPermission)
        } else if self.key().is_empty() {
            Some(ReadOnlyReason::NoPrimaryKey)
        } else {
            None
        }
    }

    fn selected(&self, query: &TableQuery) -> Result<Vec<&Column>, DriverError> {
        match &query.columns {
            Some(names) => names.iter().map(|name| self.column(name)).collect(),
            None => Ok(self.columns.iter().collect()),
        }
    }

    /// The rows of the query: the selected columns, then the key columns, all as text. Without
    /// a sort the rows come in key order, so they stay where they are after an edit. The sort
    /// names the table, or it would order by the text of the selected value. One row more than
    /// the limit tells whether there are more.
    pub(crate) fn select(&self, query: &TableQuery) -> Result<String, DriverError> {
        let key = self.key();
        let values: Vec<_> = self
            .selected(query)?
            .into_iter()
            .chain(key.iter().copied())
            .map(|column| column.read.as_str())
            .collect();
        let table = &self.ident;
        let mut sql = format!("SELECT {} FROM {table}", values.join(", "));
        if !query.filter.trim().is_empty() {
            let _ = write!(sql, " WHERE ({})", query.filter);
        }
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

    /// The page of the rows `select` returned, every value as text.
    pub(crate) fn page(
        &self,
        query: &TableQuery,
        fetched: Vec<Vec<Option<String>>>,
    ) -> Result<TablePage, DriverError> {
        let selected = self.selected(query)?.len();
        let limit = usize::try_from(query.limit).unwrap_or(usize::MAX);
        let has_more = fetched.len() > limit;
        let rows = fetched
            .into_iter()
            .take(limit)
            .map(|mut values| {
                let key = values.split_off(selected.min(values.len()));
                Ok(TableRow {
                    values,
                    key: key.into_iter().collect::<Option<_>>().ok_or_else(|| {
                        DriverError::Database("a row has no primary key value".to_owned())
                    })?,
                })
            })
            .collect::<Result<_, DriverError>>()?;
        Ok(TablePage {
            columns: self.columns.iter().map(table_column).collect(),
            rows,
            has_more,
            estimated_rows: self.estimate,
            read_only: self.read_only(),
        })
    }

    fn assignments<'a>(
        &self,
        values: &'a BTreeMap<String, Option<String>>,
        write: &mut WriteValue<'_, 'a>,
    ) -> Result<Vec<(String, String)>, DriverError> {
        values
            .iter()
            .map(|(name, value)| {
                let column = self.column(name)?;
                let value = value.as_deref().map(column.encode).transpose()?;
                Ok((column.ident.clone(), column.write.around(&write(value))))
            })
            .collect()
    }

    fn row_condition<'a>(
        &self,
        key: &'a [String],
        write: &mut WriteValue<'_, 'a>,
    ) -> Result<String, DriverError> {
        let columns = self.key();
        if columns.is_empty() || columns.len() != key.len() {
            return Err(DriverError::InvalidChange(
                "the row key does not match the primary key of the table",
            ));
        }
        let conditions = columns
            .iter()
            .zip(key)
            .map(|(column, value)| {
                let value = write(Some((column.encode)(value)?));
                Ok(format!("{} = {}", column.ident, column.find.around(&value)))
            })
            .collect::<Result<Vec<_>, DriverError>>()?;
        Ok(conditions.join(" AND "))
    }

    fn change_sql<'a>(
        &self,
        dialect: &Dialect,
        change: &'a RowChange,
        write: &mut WriteValue<'_, 'a>,
    ) -> Result<String, DriverError> {
        let table = &self.ident;
        Ok(match change {
            RowChange::Insert { values } if values.is_empty() => {
                format!("INSERT INTO {table} {}", dialect.default_row)
            }
            RowChange::Insert { values } => {
                let (columns, values): (Vec<_>, Vec<_>) =
                    self.assignments(values, write)?.into_iter().unzip();
                format!(
                    "INSERT INTO {table} ({}) VALUES ({})",
                    columns.join(", "),
                    values.join(", ")
                )
            }
            RowChange::Update { key, values } => {
                if values.is_empty() {
                    return Err(DriverError::InvalidChange("an update without values"));
                }
                let assignments: Vec<_> = self
                    .assignments(values, write)?
                    .into_iter()
                    .map(|(column, value)| format!("{column} = {value}"))
                    .collect();
                let condition = self.row_condition(key, write)?;
                format!(
                    "UPDATE {table} SET {} WHERE {condition}",
                    assignments.join(", ")
                )
            }
            RowChange::Delete { key } => {
                let condition = self.row_condition(key, write)?;
                format!("DELETE FROM {table} WHERE {condition}")
            }
        })
    }

    pub(crate) fn statement<'a>(
        &self,
        dialect: &Dialect,
        change: &'a RowChange,
    ) -> Result<Statement<'a>, DriverError> {
        let mut values = Vec::new();
        let sql = self.change_sql(dialect, change, &mut |value| {
            values.push(value);
            (dialect.placeholder)(values.len())
        })?;
        Ok(Statement {
            sql,
            values,
            one_row: !matches!(change, RowChange::Insert { .. }),
        })
    }

    /// The statements of the changes with their values in them, for the user to read.
    pub(crate) fn changes_sql(
        &self,
        dialect: &Dialect,
        literal: fn(&str) -> String,
        changes: &[RowChange],
    ) -> Result<String, DriverError> {
        let statements = changes
            .iter()
            .map(|change| {
                let sql = self.change_sql(dialect, change, &mut |value| {
                    value.map_or_else(|| "NULL".to_owned(), literal)
                })?;
                Ok(format!("{sql};"))
            })
            .collect::<Result<Vec<_>, DriverError>>()?;
        Ok(statements.join("\n"))
    }
}

fn table_column(column: &Column) -> TableColumn {
    TableColumn {
        name: column.name.clone(),
        ident: column.ident.clone(),
        data_type: column.data_type.clone(),
        kind: column.kind,
        primary_key: column.key_position.is_some(),
        foreign_key: column.foreign_key,
        nullable: column.nullable,
        has_default: column.has_default,
        generated: column.generated,
        values: column.values.clone(),
    }
}

#[cfg(test)]
mod tests {
    use dbrew_core::TableSort;

    use super::*;
    use crate::sql::Escapes;

    const NUMBERED: Dialect = Dialect {
        placeholder: |position| format!("${position}"),
        default_row: "DEFAULT VALUES",
        quotes: &[('\'', Escapes::Never)],
        dollar_quotes: false,
        hash_comments: false,
    };

    fn refuse_x(text: &str) -> Result<&str, DriverError> {
        if text == "x" {
            Err(DriverError::InvalidChange("no x"))
        } else {
            Ok(text)
        }
    }

    fn column(name: &str, key_position: Option<i64>) -> Column {
        Column {
            name: name.to_owned(),
            ident: format!("\"{name}\""),
            data_type: "text".to_owned(),
            kind: DataKind::Text,
            nullable: true,
            has_default: false,
            generated: false,
            key_position,
            foreign_key: false,
            values: None,
            read: format!("read(\"{name}\")"),
            write: Bind::new("write(", ")"),
            find: Bind::new("find(", ")"),
            encode: refuse_x,
        }
    }

    fn relation(columns: Vec<Column>) -> Relation {
        Relation {
            ident: "t".to_owned(),
            is_view: false,
            writable: true,
            estimate: None,
            columns,
        }
    }

    fn order_items() -> Relation {
        relation(vec![
            column("line", Some(2)),
            column("order_id", Some(1)),
            column("note", None),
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

    fn texts(values: &[&str]) -> Vec<Option<String>> {
        values
            .iter()
            .map(|value| Some((*value).to_owned()))
            .collect()
    }

    #[test]
    fn selects_every_column_then_the_key_in_key_order() {
        let sql = order_items().select(&query()).unwrap();

        assert_eq!(
            sql,
            "SELECT read(\"line\"), read(\"order_id\"), read(\"note\"), read(\"order_id\"), \
             read(\"line\") FROM t ORDER BY t.\"order_id\", t.\"line\" LIMIT 501 OFFSET 0"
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
            "SELECT read(\"note\"), read(\"order_id\"), read(\"line\") FROM t \
             WHERE (line > 1 OR note IS NULL) ORDER BY t.\"note\" DESC, t.\"line\" ASC \
             LIMIT 101 OFFSET 200"
        );
    }

    #[test]
    fn leaves_the_rows_unordered_without_a_key_or_a_sort() {
        let sql = relation(vec![column("note", None)])
            .select(&query())
            .unwrap();

        assert_eq!(sql, "SELECT read(\"note\") FROM t LIMIT 501 OFFSET 0");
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
    fn splits_the_fetched_rows_into_values_and_keys_up_to_the_limit() {
        let query = TableQuery {
            columns: Some(vec!["note".to_owned()]),
            limit: 1,
            ..query()
        };

        let page = order_items()
            .page(
                &query,
                vec![texts(&["a", "7", "1"]), texts(&["b", "7", "2"])],
            )
            .unwrap();

        assert_eq!(
            (&page.rows, page.has_more),
            (
                &vec![TableRow {
                    values: vec![Some("a".to_owned())],
                    key: key(&["7", "1"]),
                }],
                true
            )
        );
    }

    #[test]
    fn updates_one_row_by_its_whole_key() {
        let change = RowChange::Update {
            key: key(&["7", "2"]),
            values: values(&[("note", None), ("line", Some("3"))]),
        };

        let relation = order_items();
        let statement = relation.statement(&NUMBERED, &change).unwrap();

        assert_eq!(
            (statement.sql.as_str(), statement.values, statement.one_row),
            (
                "UPDATE t SET \"line\" = write($1), \"note\" = write($2) \
                 WHERE \"order_id\" = find($3) AND \"line\" = find($4)",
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
        let statement = relation.statement(&NUMBERED, &change).unwrap();

        assert_eq!(
            (statement.sql.as_str(), statement.values, statement.one_row),
            (
                "INSERT INTO t (\"note\", \"order_id\") VALUES (write($1), write($2))",
                vec![Some("O'Brien"), Some("7")],
                false
            )
        );
    }

    #[test]
    fn inserts_a_row_of_defaults_when_no_value_is_given() {
        let change = RowChange::Insert {
            values: BTreeMap::new(),
        };

        let relation = order_items();
        let statement = relation.statement(&NUMBERED, &change).unwrap();

        assert_eq!(statement.sql, "INSERT INTO t DEFAULT VALUES");
    }

    #[test]
    fn deletes_one_row_by_its_key() {
        let change = RowChange::Delete {
            key: key(&["7", "2"]),
        };

        let relation = order_items();
        let statement = relation.statement(&NUMBERED, &change).unwrap();

        assert_eq!(
            (statement.sql.as_str(), statement.values),
            (
                "DELETE FROM t WHERE \"order_id\" = find($1) AND \"line\" = find($2)",
                vec![Some("7"), Some("2")]
            )
        );
    }

    #[test]
    fn shows_every_change_with_its_values() {
        let quoted = |text: &str| format!("'{}'", text.replace('\'', "''"));
        let changes = [
            RowChange::Insert {
                values: BTreeMap::new(),
            },
            RowChange::Insert {
                values: values(&[("note", Some("O'Brien $1")), ("line", Some("3"))]),
            },
            RowChange::Update {
                key: key(&["7", "2"]),
                values: values(&[("note", None)]),
            },
            RowChange::Delete {
                key: key(&["7", "2"]),
            },
        ];

        let sql = order_items()
            .changes_sql(&NUMBERED, quoted, &changes)
            .unwrap();

        assert_eq!(
            sql,
            "INSERT INTO t DEFAULT VALUES;\n\
             INSERT INTO t (\"line\", \"note\") VALUES (write('3'), write('O''Brien $1'));\n\
             UPDATE t SET \"note\" = write(NULL) \
             WHERE \"order_id\" = find('7') AND \"line\" = find('2');\n\
             DELETE FROM t WHERE \"order_id\" = find('7') AND \"line\" = find('2');"
        );
    }

    #[test]
    fn refuses_a_value_the_column_cannot_take() {
        let changes = [
            RowChange::Insert {
                values: values(&[("note", Some("x"))]),
            },
            RowChange::Delete {
                key: key(&["x", "1"]),
            },
        ];

        let relation = order_items();
        let errors = changes.map(|change| relation.statement(&NUMBERED, &change).err());

        assert_eq!(
            errors,
            [
                Some(DriverError::InvalidChange("no x")),
                Some(DriverError::InvalidChange("no x"))
            ]
        );
    }

    #[test]
    fn refuses_a_key_that_does_not_cover_the_primary_key() {
        let change = RowChange::Delete { key: key(&["7"]) };

        let relation = order_items();
        let error = relation.statement(&NUMBERED, &change).err();

        assert!(matches!(error, Some(DriverError::InvalidChange(_))));
    }

    #[test]
    fn says_why_a_table_is_read_only() {
        let mut view = order_items();
        view.is_view = true;
        let mut forbidden = order_items();
        forbidden.writable = false;
        let keyless = relation(vec![column("note", None)]);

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
