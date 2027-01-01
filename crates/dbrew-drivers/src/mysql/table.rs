use dbrew_core::{DataKind, RowChange, TablePage, TableQuery};
use sqlx::{AssertSqlSafe, Connection, MySqlConnection, MySqlPool, Row};

use super::structure::{DDL, listed_values};
use super::{DIALECT, column_kind, error_number, quote, split_table_id};
use crate::DriverError;
use crate::sql::{self, Bind, Column, Encode, Relation};

const TABLE_ACCESS_DENIED: u16 = 1142;
const COLUMN_ACCESS_DENIED: u16 = 1143;

const RELATION: &str = "SELECT TABLE_TYPE IN ('VIEW', 'SYSTEM VIEW') AS is_view, \
            CAST(TABLE_ROWS AS DOUBLE) AS estimate, @@read_only AS server_read_only \
     FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?";

const COLUMNS: &str = "SELECT c.COLUMN_NAME AS name, c.DATA_TYPE AS data_type, \
            c.COLUMN_TYPE AS column_type, c.IS_NULLABLE = 'YES' AS nullable, \
            c.COLUMN_DEFAULT IS NOT NULL OR c.EXTRA LIKE '%auto_increment%' AS has_default, \
            c.EXTRA LIKE '%VIRTUAL GENERATED%' OR c.EXTRA LIKE '%STORED GENERATED%' AS `generated`, \
            CAST(k.ORDINAL_POSITION AS SIGNED) AS key_position, \
            EXISTS (SELECT 1 FROM information_schema.KEY_COLUMN_USAGE f \
              WHERE f.TABLE_SCHEMA = c.TABLE_SCHEMA AND f.TABLE_NAME = c.TABLE_NAME \
              AND f.COLUMN_NAME = c.COLUMN_NAME AND f.REFERENCED_TABLE_NAME IS NOT NULL) AS foreign_key \
     FROM information_schema.COLUMNS c \
     LEFT JOIN information_schema.KEY_COLUMN_USAGE k ON k.TABLE_SCHEMA = c.TABLE_SCHEMA \
       AND k.TABLE_NAME = c.TABLE_NAME AND k.COLUMN_NAME = c.COLUMN_NAME \
       AND k.CONSTRAINT_NAME = 'PRIMARY' \
     WHERE c.TABLE_SCHEMA = ? AND c.TABLE_NAME = ? \
     ORDER BY c.ORDINAL_POSITION";

#[derive(sqlx::FromRow)]
struct RelationRow {
    is_view: bool,
    estimate: Option<f64>,
    server_read_only: bool,
}

#[derive(sqlx::FromRow)]
struct ColumnRow {
    name: String,
    data_type: String,
    column_type: String,
    nullable: bool,
    has_default: bool,
    generated: bool,
    key_position: Option<i64>,
    foreign_key: bool,
}

fn bits(text: &str) -> Result<&str, DriverError> {
    if text.chars().all(|digit| matches!(digit, '0' | '1')) {
        Ok(text)
    } else {
        Err(DriverError::InvalidChange(
            "bits are written in binary digits, for example 1010",
        ))
    }
}

/// Values travel as `CAST(... AS CHAR)` text, except what has no text form: binary data goes as
/// hex (`0xCAFE`), bits as binary digits and geometry as WKT. Text compared with an integer is
/// compared as a floating point number, which cannot tell large keys apart, so integer keys are
/// found as integers.
fn column(row: ColumnRow) -> Column {
    let ident = quote(&row.name);
    let (read, write, encode): (String, Bind, Encode) = match row.data_type.as_str() {
        "binary" | "varbinary" | "tinyblob" | "blob" | "mediumblob" | "longblob" => (
            format!("CONCAT('0x', HEX({ident}))"),
            Bind::new("UNHEX(", ")"),
            sql::binary,
        ),
        "bit" => (
            format!("BIN({ident})"),
            Bind::new("CAST(CONV(", ", 2, 10) AS UNSIGNED)"),
            bits,
        ),
        "geometry" | "point" | "linestring" | "polygon" | "multipoint" | "multilinestring"
        | "multipolygon" | "geomcollection" | "geometrycollection" => (
            format!("ST_AsText({ident})"),
            Bind::new("ST_GeomFromText(", ")"),
            Column::as_text,
        ),
        _ => (
            format!("CAST({ident} AS CHAR)"),
            Bind::new("", ""),
            Column::as_text,
        ),
    };
    let find = match row.data_type.as_str() {
        "tinyint" | "smallint" | "mediumint" | "int" | "bigint"
            if row.column_type.ends_with("unsigned") =>
        {
            Bind::new("CAST(", " AS UNSIGNED)")
        }
        "tinyint" | "smallint" | "mediumint" | "int" | "bigint" => {
            Bind::new("CAST(", " AS SIGNED)")
        }
        _ => write.clone(),
    };
    let kind = column_kind(&row.data_type, &row.column_type);
    let values = match row.data_type.as_str() {
        "enum" => listed_values(&row.column_type),
        _ if kind == DataKind::Bool => Some(sql::truth_values()),
        _ => None,
    };
    Column {
        kind,
        values,
        name: row.name,
        ident,
        data_type: row.column_type,
        nullable: row.nullable,
        has_default: row.has_default,
        generated: row.generated,
        key_position: row.key_position,
        foreign_key: row.foreign_key,
        read,
        write,
        find,
        encode,
    }
}

/// The table. `writable` only says whether the server takes writes at all: `may_write` asks
/// for the user's privileges.
async fn load(connection: &mut MySqlConnection, table: &str) -> Result<Relation, DriverError> {
    let unknown = || DriverError::UnknownTable(table.to_owned());
    let (schema, name) = split_table_id(table).ok_or_else(unknown)?;
    let row: Option<RelationRow> = sqlx::query_as(RELATION)
        .bind(&schema)
        .bind(&name)
        .fetch_optional(&mut *connection)
        .await?;
    let row = row.ok_or_else(unknown)?;
    let columns: Vec<ColumnRow> = sqlx::query_as(COLUMNS)
        .bind(&schema)
        .bind(&name)
        .fetch_all(&mut *connection)
        .await?;
    Ok(Relation {
        ident: table.to_owned(),
        is_view: row.is_view,
        writable: !row.is_view && !row.server_read_only,
        estimate: row.estimate,
        columns: columns.into_iter().map(column).collect(),
    })
}

/// Asks the server whether the user may insert, update and delete rows: explaining a statement
/// needs the privileges of the statement, and runs nothing. MySQL refuses to explain a write in
/// a read-only transaction, so this runs before one.
async fn may_write(
    connection: &mut MySqlConnection,
    relation: &Relation,
) -> Result<bool, DriverError> {
    let table = &relation.ident;
    let mut sql = format!(
        "EXPLAIN INSERT INTO {table} () VALUES (); EXPLAIN DELETE FROM {table} WHERE FALSE"
    );
    if let Some(column) = relation.columns.iter().find(|column| !column.generated) {
        let column = &column.ident;
        sql.push_str(&format!(
            "; EXPLAIN UPDATE {table} SET {column} = {column} WHERE FALSE"
        ));
    }
    match sqlx::raw_sql(AssertSqlSafe(sql))
        .execute(&mut *connection)
        .await
    {
        Ok(_) => Ok(true),
        Err(error)
            if matches!(
                error_number(&error),
                Some(TABLE_ACCESS_DENIED | COLUMN_ACCESS_DENIED)
            ) =>
        {
            Ok(false)
        }
        Err(error) => Err(error.into()),
    }
}

/// Loads one page of a table in a read-only transaction, so a filter cannot change anything.
/// The page query is prepared, so the server takes one statement only.
pub(super) async fn page(
    pool: &MySqlPool,
    table: &str,
    query: &TableQuery,
) -> Result<TablePage, DriverError> {
    sql::check_filter(&query.filter, &DIALECT)?;
    let mut connection = pool.acquire().await?;
    let mut relation = load(&mut connection, table).await?;
    relation.writable = relation.writable && may_write(&mut connection, &relation).await?;
    let mut transaction = connection.begin_with("START TRANSACTION READ ONLY").await?;
    let fetched = sqlx::query(AssertSqlSafe(relation.select(query)?))
        .persistent(false)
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
    pool: &MySqlPool,
    table: &str,
    changes: &[RowChange],
) -> Result<String, DriverError> {
    let mut connection = pool.acquire().await?;
    load(&mut connection, table)
        .await?
        .changes_sql(&DIALECT, |text| DDL.literal(text), changes)
}

/// Applies the changes in one transaction. An update or delete that does not hit exactly one
/// row undoes everything: the row was changed or removed by someone else. The connection counts
/// the rows an update matched, not the ones it changed (sqlx's `found_rows`), so writing a value
/// a row already has still hits it. The server checks the privileges.
pub(super) async fn apply(
    pool: &MySqlPool,
    table: &str,
    changes: &[RowChange],
) -> Result<(), DriverError> {
    let mut connection = pool.acquire().await?;
    let relation = load(&mut connection, table).await?;
    let mut transaction = connection.begin().await?;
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

    fn column_row(name: &str, data_type: &str, key_position: Option<i64>) -> ColumnRow {
        ColumnRow {
            name: name.to_owned(),
            data_type: data_type.to_owned(),
            column_type: data_type.to_owned(),
            nullable: true,
            has_default: false,
            generated: false,
            key_position,
            foreign_key: false,
        }
    }

    fn relation(rows: Vec<ColumnRow>) -> Relation {
        Relation {
            ident: "`shop`.`t`".to_owned(),
            is_view: false,
            writable: true,
            estimate: None,
            columns: rows.into_iter().map(column).collect(),
        }
    }

    fn values(entries: &[(&str, &str)]) -> BTreeMap<String, Option<String>> {
        entries
            .iter()
            .map(|(name, value)| ((*name).to_owned(), Some((*value).to_owned())))
            .collect()
    }

    #[test]
    fn reads_values_that_are_not_text_in_a_text_form() {
        let query = TableQuery {
            columns: None,
            filter: String::new(),
            sort: Vec::new(),
            limit: 10,
            offset: 0,
        };

        let sql = relation(vec![
            column_row("note", "text", None),
            column_row("data", "varbinary", None),
            column_row("flags", "bit", None),
            column_row("place", "point", None),
        ])
        .select(&query)
        .unwrap();

        assert_eq!(
            sql,
            "SELECT CAST(`note` AS CHAR), CONCAT('0x', HEX(`data`)), BIN(`flags`), \
             ST_AsText(`place`) FROM `shop`.`t` LIMIT 11 OFFSET 0"
        );
    }

    #[test]
    fn writes_values_that_are_not_text_from_their_text_form() {
        let change = RowChange::Insert {
            values: values(&[
                ("data", "0xCAFE"),
                ("flags", "1010"),
                ("note", "hi"),
                ("place", "POINT(1 2)"),
            ]),
        };

        let relation = relation(vec![
            column_row("data", "blob", None),
            column_row("flags", "bit", None),
            column_row("note", "text", None),
            column_row("place", "point", None),
        ]);
        let statement = relation.statement(&DIALECT, &change).unwrap();

        assert_eq!(
            (statement.sql.as_str(), statement.values),
            (
                "INSERT INTO `shop`.`t` (`data`, `flags`, `note`, `place`) VALUES \
                 (UNHEX(?), CAST(CONV(?, 2, 10) AS UNSIGNED), ?, ST_GeomFromText(?))",
                vec![Some("CAFE"), Some("1010"), Some("hi"), Some("POINT(1 2)")]
            )
        );
    }

    #[test]
    fn refuses_binary_data_and_bits_it_cannot_read() {
        let relation = relation(vec![
            column_row("data", "blob", None),
            column_row("flags", "bit", None),
        ]);

        let errors = [("data", "0xCAF"), ("data", "hello"), ("flags", "12")].map(|(name, text)| {
            let change = RowChange::Insert {
                values: values(&[(name, text)]),
            };
            relation.statement(&DIALECT, &change).err()
        });

        assert!(
            errors
                .iter()
                .all(|error| matches!(error, Some(DriverError::InvalidChange(_)))),
            "{errors:?}"
        );
    }

    #[test]
    fn finds_rows_by_integer_keys_as_integers() {
        let mut unsigned = column_row("id", "bigint", Some(1));
        unsigned.column_type = "bigint unsigned".to_owned();
        let signed = column_row("line", "int", Some(2));
        let change = RowChange::Delete {
            key: vec!["7".to_owned(), "2".to_owned()],
        };

        let relation = relation(vec![unsigned, signed]);
        let statement = relation.statement(&DIALECT, &change).unwrap();

        assert_eq!(
            statement.sql,
            "DELETE FROM `shop`.`t` WHERE `id` = CAST(? AS UNSIGNED) AND `line` = CAST(? AS SIGNED)"
        );
    }
}
