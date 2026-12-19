use std::fmt::Write;

use super::{DIALECT, data_kind, error_number};
use crate::DriverError;
use crate::sql::{self, Results, Runs};
use dbrew_core::{QueryColumn, QueryResult};
use futures_util::TryStreamExt;
use sqlx::mysql::{MySqlColumn, MySqlRow, MySqlTypeInfo};
use sqlx::{
    AssertSqlSafe, Column, ConnectOptions, Connection, Either, Executor, MySql, MySqlConnection,
    MySqlPool, Row, SqlSafeStr, Statement, Type, TypeInfo,
};

const TRANSACTION_IN_PROGRESS: u16 = 1568;

/// Runs the SQL on a connection of its own and closes it, so nothing the SQL sets (a variable,
/// a session setting, an open transaction) reaches the queries the app runs itself.
pub(super) async fn run(
    pool: &MySqlPool,
    runs: &Runs<u64>,
    run_id: &str,
    sql: &str,
) -> Result<QueryResult, DriverError> {
    let mut connection = pool.acquire().await?;
    let result = run_stoppable(&mut connection, runs, run_id, sql).await;
    runs.end(run_id).await;
    let _ = connection.close().await;
    result
}

async fn run_stoppable(
    connection: &mut MySqlConnection,
    runs: &Runs<u64>,
    run_id: &str,
    sql: &str,
) -> Result<QueryResult, DriverError> {
    register(connection, runs, run_id).await?;
    let result = run_on(connection, sql).await?;
    if transaction_open(connection).await? {
        return Err(DriverError::OpenTransaction);
    }
    Ok(result)
}

/// MySQL refuses to change the characteristics of a transaction that is in progress; with none
/// in progress the change only applies to the next one, and the connection is closed before it.
async fn transaction_open(connection: &mut MySqlConnection) -> Result<bool, DriverError> {
    match sqlx::raw_sql("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        .execute(&mut *connection)
        .await
    {
        Ok(_) => Ok(false),
        Err(error) if error_number(&error) == Some(TRANSACTION_IN_PROGRESS) => Ok(true),
        Err(error) => Err(error.into()),
    }
}

async fn register(
    connection: &mut MySqlConnection,
    runs: &Runs<u64>,
    run_id: &str,
) -> Result<(), DriverError> {
    let id: u64 = sqlx::query_scalar("SELECT CONNECTION_ID()")
        .fetch_one(&mut *connection)
        .await?;
    runs.start(run_id, id).await;
    Ok(())
}

/// Runs one statement in a read-only transaction, on a connection of its own that is closed
/// afterwards, which rolls the transaction back. The session is read-only too, so a `COMMIT`
/// does not open the way to a write.
pub(super) async fn run_read_only(
    pool: &MySqlPool,
    runs: &Runs<u64>,
    run_id: &str,
    sql: &str,
) -> Result<QueryResult, DriverError> {
    let mut connection = pool.acquire().await?;
    let result = read_only(&mut connection, runs, run_id, sql).await;
    runs.end(run_id).await;
    let _ = connection.close().await;
    result
}

async fn read_only(
    connection: &mut MySqlConnection,
    runs: &Runs<u64>,
    run_id: &str,
    sql: &str,
) -> Result<QueryResult, DriverError> {
    let sql = sql::single_statement(sql, &DIALECT)?;
    register(connection, runs, run_id).await?;
    sqlx::raw_sql("SET SESSION TRANSACTION READ ONLY; START TRANSACTION READ ONLY")
        .execute(&mut *connection)
        .await?;
    // Preparing takes one statement only, by the server's own parser, in case it reads the SQL
    // differently from `single_statement` (with NO_BACKSLASH_ESCAPES, for example).
    connection
        .prepare(AssertSqlSafe(sql).into_sql_str())
        .await?;
    run_on(connection, sql).await
}

/// Asks the server to cancel the run. The run itself then ends with the server's error.
pub(super) async fn stop(
    pool: &MySqlPool,
    runs: &Runs<u64>,
    run_id: &str,
) -> Result<(), DriverError> {
    let Some(id) = runs.session(run_id).await else {
        return Ok(());
    };
    // Not a connection of the pool: runs can hold all of them.
    let mut connection = pool.connect_options().connect().await?;
    let stopped = sqlx::raw_sql(AssertSqlSafe(format!("KILL QUERY {id}")))
        .execute(&mut connection)
        .await;
    let _ = connection.close().await;
    stopped?;
    Ok(())
}

async fn run_on(connection: &mut MySqlConnection, sql: &str) -> Result<QueryResult, DriverError> {
    let mut results: Results<MySqlColumn> = Results::default();
    // The text protocol: any number of statements, and every value arrives as text.
    let mut stream = sqlx::raw_sql(AssertSqlSafe(sql)).fetch_many(&mut *connection);
    while let Some(item) = stream.try_next().await? {
        match item {
            Either::Left(done) => results.done(done.rows_affected()),
            Either::Right(row) => results.row(row.columns(), || texts(&row))?,
        }
    }
    drop(stream);

    // A statement that returned no rows did not say whether it has columns. Preparing it tells;
    // that fails for several statements, which then count as having none.
    if results.columns().is_empty()
        && let Ok(statement) = connection.prepare(AssertSqlSafe(sql).into_sql_str()).await
    {
        results.set_columns(statement.columns().to_vec());
    }

    let columns = results.columns().iter().map(describe).collect();
    Ok(results.into_result(columns))
}

/// How a value of the type arrives in the text protocol.
enum Shape {
    Text,
    Bytes,
    Bits,
}

fn shape(info: &MySqlTypeInfo) -> Shape {
    match info.name() {
        "BIT" => Shape::Bits,
        "GEOMETRY" => Shape::Bytes,
        _ if <str as Type<MySql>>::compatible(info) => Shape::Text,
        _ if <[u8] as Type<MySql>>::compatible(info) => Shape::Bytes,
        _ => Shape::Text,
    }
}

fn hex(bytes: &[u8]) -> String {
    let mut text = String::from("0x");
    for byte in bytes {
        let _ = write!(text, "{byte:02X}");
    }
    text
}

/// Binary data as hex, bits as binary digits, everything else as the text the server sent.
fn text(bytes: &[u8], info: &MySqlTypeInfo) -> String {
    match shape(info) {
        Shape::Bytes => hex(bytes),
        Shape::Bits => {
            let number = bytes
                .iter()
                .fold(0_u64, |number, byte| (number << 8) | u64::from(*byte));
            format!("{number:b}")
        }
        Shape::Text => match std::str::from_utf8(bytes) {
            Ok(text) => text.to_owned(),
            Err(_) => hex(bytes),
        },
    }
}

fn texts(row: &MySqlRow) -> Result<Vec<Option<String>>, DriverError> {
    row.columns()
        .iter()
        .map(|column| {
            let bytes: Option<&[u8]> = row.try_get_unchecked(column.ordinal())?;
            Ok(bytes.map(|bytes| text(bytes, column.type_info())))
        })
        .collect()
}

/// A string column with a `_bin` collation carries the binary flag, which makes sqlx name it
/// like binary data; its name is the text type.
fn type_name(info: &MySqlTypeInfo) -> String {
    let name = info.name().to_lowercase();
    if !<str as Type<MySql>>::compatible(info) {
        return name;
    }
    match name.as_str() {
        "binary" => "char",
        "varbinary" => "varchar",
        "tinyblob" => "tinytext",
        "blob" => "text",
        "mediumblob" => "mediumtext",
        "longblob" => "longtext",
        _ => return name,
    }
    .to_owned()
}

fn describe(column: &MySqlColumn) -> QueryColumn {
    let data_type = type_name(column.type_info());
    QueryColumn {
        name: column.name().to_owned(),
        kind: data_kind(data_type.split_whitespace().next().unwrap_or_default()),
        data_type,
    }
}
