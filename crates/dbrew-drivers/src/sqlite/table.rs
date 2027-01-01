use dbrew_core::{DataKind, RowChange, TablePage, TableQuery};
use sqlx::{AssertSqlSafe, Connection, SqliteConnection, SqlitePool};

use super::structure::DDL;
use super::{DIALECT, data_kind, quote, table_name, texts};
use crate::DriverError;
use crate::sql::{self, Bind, Column, Encode, Relation};

const COLUMNS: &str = concat!(
    "SELECT t.type = 'view' AS is_view, c.name AS name, c.type AS data_type, ",
    nullable!(),
    " AS nullable, (c.dflt_value IS NOT NULL OR ",
    rowid_alias!(),
    ") AS has_default, c.hidden IN (2, 3) AS \"generated\", c.pk AS key_position, \
     EXISTS (SELECT 1 FROM pragma_foreign_key_list(t.name, t.schema) f \
             WHERE f.\"from\" = c.name) AS foreign_key \
     FROM pragma_table_list t JOIN pragma_table_xinfo(t.name, t.schema) c \
     WHERE t.name = ? AND c.hidden <> 1 AND ",
    user_relations!(),
    " ORDER BY c.cid"
);

#[derive(sqlx::FromRow)]
struct ColumnRow {
    is_view: bool,
    name: String,
    data_type: String,
    nullable: bool,
    has_default: bool,
    generated: bool,
    key_position: i64,
    foreign_key: bool,
}

/// A column declared as BLOB holds binary data, written as hex like it is read. Any other
/// column takes the text, and SQLite turns it into a number when the column's type asks for
/// one.
fn column(row: ColumnRow) -> Column {
    let ident = quote(&row.name);
    let (write, encode): (Bind, Encode) = if row.data_type.to_ascii_lowercase().contains("blob") {
        (Bind::new("unhex(", ")"), sql::binary)
    } else {
        (Bind::new("", ""), Column::as_text)
    };
    let kind = data_kind(&row.data_type);
    Column {
        kind,
        values: (kind == DataKind::Bool).then(sql::truth_values),
        read: ident.clone(),
        name: row.name,
        ident,
        data_type: row.data_type,
        nullable: row.nullable,
        has_default: row.has_default,
        generated: row.generated,
        key_position: (row.key_position > 0).then_some(row.key_position),
        foreign_key: row.foreign_key,
        find: write.clone(),
        write,
        encode,
    }
}

async fn load(connection: &mut SqliteConnection, table: &str) -> Result<Relation, DriverError> {
    let unknown = || DriverError::UnknownTable(table.to_owned());
    let name = table_name(table).ok_or_else(unknown)?;
    let rows: Vec<ColumnRow> = sqlx::query_as(COLUMNS)
        .bind(&name)
        .fetch_all(&mut *connection)
        .await?;
    let is_view = rows.first().ok_or_else(unknown)?.is_view;
    Ok(Relation {
        ident: table.to_owned(),
        is_view,
        writable: !is_view,
        estimate: None,
        columns: rows.into_iter().map(column).collect(),
    })
}

/// Loads one page of a table. A filter is one expression, and an SQLite expression cannot
/// write. The values are read as they are and turned into text here: SQLite's own text form of
/// a real number loses digits.
pub(super) async fn page(
    pool: &SqlitePool,
    table: &str,
    query: &TableQuery,
) -> Result<TablePage, DriverError> {
    sql::check_filter(&query.filter, &DIALECT)?;
    let mut connection = pool.acquire().await?;
    let relation = load(&mut connection, table).await?;
    let fetched = sqlx::query(AssertSqlSafe(relation.select(query)?))
        .persistent(false)
        .fetch_all(&mut *connection)
        .await?;
    let rows = fetched
        .iter()
        .map(texts)
        .collect::<Result<_, DriverError>>()?;
    relation.page(query, rows)
}

pub(super) async fn changes_sql(
    pool: &SqlitePool,
    table: &str,
    changes: &[RowChange],
) -> Result<String, DriverError> {
    let mut connection = pool.acquire().await?;
    load(&mut connection, table)
        .await?
        .changes_sql(&DIALECT, |text| DDL.literal(text), changes)
}

/// Applies the changes in one transaction, which takes the write lock at once. An update or
/// delete that does not hit exactly one row undoes everything: the row was changed or removed
/// by someone else.
pub(super) async fn apply(
    pool: &SqlitePool,
    table: &str,
    changes: &[RowChange],
) -> Result<(), DriverError> {
    let mut connection = pool.acquire().await?;
    let relation = load(&mut connection, table).await?;
    let mut transaction = connection.begin_with("BEGIN IMMEDIATE").await?;
    for change in changes {
        let statement = relation.statement(&DIALECT, change)?;
        let mut query = sqlx::query(AssertSqlSafe(statement.sql)).persistent(false);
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

    fn column_row(name: &str, data_type: &str, key_position: i64) -> ColumnRow {
        ColumnRow {
            is_view: false,
            name: name.to_owned(),
            data_type: data_type.to_owned(),
            nullable: true,
            has_default: false,
            generated: false,
            key_position,
            foreign_key: false,
        }
    }

    fn relation(rows: Vec<ColumnRow>) -> Relation {
        Relation {
            ident: "\"main\".\"t\"".to_owned(),
            is_view: false,
            writable: true,
            estimate: None,
            columns: rows.into_iter().map(column).collect(),
        }
    }

    #[test]
    fn writes_binary_data_from_hex_and_everything_else_as_text() {
        let change = RowChange::Update {
            key: vec!["0x01".to_owned()],
            values: BTreeMap::from([
                ("data".to_owned(), Some("0xCAFE".to_owned())),
                ("price".to_owned(), Some("1.5".to_owned())),
            ]),
        };

        let relation = relation(vec![
            column_row("id", "BLOB", 1),
            column_row("data", "blob", 0),
            column_row("price", "REAL", 0),
        ]);
        let statement = relation.statement(&DIALECT, &change).unwrap();

        assert_eq!(
            (statement.sql.as_str(), statement.values),
            (
                "UPDATE \"main\".\"t\" SET \"data\" = unhex(?), \"price\" = ? \
                 WHERE \"id\" = unhex(?)",
                vec![Some("CAFE"), Some("1.5"), Some("01")]
            )
        );
    }

    #[test]
    fn refuses_binary_data_that_is_not_hex() {
        let change = RowChange::Insert {
            values: BTreeMap::from([("data".to_owned(), Some("hello".to_owned()))]),
        };

        let relation = relation(vec![column_row("data", "BLOB", 0)]);
        let error = relation.statement(&DIALECT, &change).err();

        assert!(
            matches!(error, Some(DriverError::InvalidChange(_))),
            "{error:?}"
        );
    }
}
