use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use dbrew_core::{QueryColumn, QueryResult};
use futures_util::TryStreamExt;
use sqlx::sqlite::{SqliteColumn, SqliteConnectOptions, SqliteRow};
use sqlx::{
    AssertSqlSafe, Column, ConnectOptions, Connection, Either, Executor, Row, SqlSafeStr,
    SqliteConnection, SqlitePool, Statement, TypeInfo, ValueRef,
};

use super::{DIALECT, data_kind, texts};
use crate::DriverError;
use crate::sql::{self, Results, Runs};

/// How many steps of SQLite's virtual machine run between two checks for Stop.
const STEPS_PER_CHECK: i32 = 1000;

/// Runs the SQL on a connection of its own and closes it, so nothing the SQL sets (a pragma, an
/// attached database, an open transaction) reaches the queries the app runs itself.
pub(super) async fn run(
    pool: &SqlitePool,
    runs: &Runs<Arc<AtomicBool>>,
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
    connection: &mut SqliteConnection,
    runs: &Runs<Arc<AtomicBool>>,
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

/// SQLite refuses to begin a transaction inside another one. The one this begins ends when the
/// connection is closed.
async fn transaction_open(connection: &mut SqliteConnection) -> Result<bool, DriverError> {
    match sqlx::raw_sql("BEGIN").execute(&mut *connection).await {
        Ok(_) => Ok(false),
        Err(sqlx::Error::Database(error)) if error.message().contains("within a transaction") => {
            Ok(true)
        }
        Err(error) => Err(error.into()),
    }
}

/// SQLite has no server to ask: the connection itself checks a flag while it runs and stops
/// when `stop` sets it.
async fn register(
    connection: &mut SqliteConnection,
    runs: &Runs<Arc<AtomicBool>>,
    run_id: &str,
) -> Result<(), DriverError> {
    let stopped = Arc::new(AtomicBool::new(false));
    let flag = Arc::clone(&stopped);
    connection
        .lock_handle()
        .await?
        .set_progress_handler(STEPS_PER_CHECK, move || !flag.load(Ordering::Relaxed));
    runs.start(run_id, stopped).await;
    Ok(())
}

/// Runs one statement on a connection that opens the file read-only, with `query_only` on, so
/// neither the file nor a file the SQL attaches or vacuums into can be written.
pub(super) async fn run_read_only(
    options: &SqliteConnectOptions,
    runs: &Runs<Arc<AtomicBool>>,
    run_id: &str,
    sql: &str,
) -> Result<QueryResult, DriverError> {
    let sql = sql::single_statement(sql, &DIALECT)?;
    let mut connection = options
        .clone()
        .read_only(true)
        .pragma("query_only", "ON")
        .connect()
        .await?;
    let result = match register(&mut connection, runs, run_id).await {
        Ok(()) => run_on(&mut connection, sql).await,
        Err(error) => Err(error),
    };
    runs.end(run_id).await;
    let _ = connection.close().await;
    result
}

/// Makes the run fail with "interrupted". A run that has ended is left alone.
pub(super) async fn stop(runs: &Runs<Arc<AtomicBool>>, run_id: &str) {
    if let Some(stopped) = runs.session(run_id).await {
        stopped.store(true, Ordering::Relaxed);
    }
}

async fn run_on(connection: &mut SqliteConnection, sql: &str) -> Result<QueryResult, DriverError> {
    let mut results: Results<QueryColumn> = Results::default();
    let mut stream = sqlx::raw_sql(AssertSqlSafe(sql)).fetch_many(&mut *connection);
    while let Some(item) = stream.try_next().await? {
        match item {
            Either::Left(done) => results.done(done.rows_affected()),
            Either::Right(row) => results.row(|| describe_row(&row), || texts(&row))?,
        }
    }
    drop(stream);

    // A statement that returned no rows did not say whether it has columns. Preparing it tells;
    // that fails for several statements, which then count as having none.
    if results.columns().is_empty()
        && let Ok(statement) = connection.prepare(AssertSqlSafe(sql).into_sql_str()).await
    {
        results.set_columns(
            statement
                .columns()
                .iter()
                .map(|column| describe(column, None))
                .collect(),
        );
    }

    let columns = results.columns().to_vec();
    Ok(results.into_result(columns))
}

/// The declared type of a column, or for an expression, which has none, the storage class of
/// its value in the first row.
fn describe(column: &SqliteColumn, value: Option<&str>) -> QueryColumn {
    let declared = column.type_info();
    let data_type = if declared.is_null() {
        value.unwrap_or_default()
    } else {
        declared.name()
    }
    .to_lowercase();
    QueryColumn {
        name: column.name().to_owned(),
        kind: data_kind(&data_type),
        data_type,
    }
}

fn describe_row(row: &SqliteRow) -> Vec<QueryColumn> {
    row.columns()
        .iter()
        .map(|column| {
            let value = row
                .try_get_raw(column.ordinal())
                .ok()
                .filter(|value| !value.is_null())
                .map(|value| value.type_info().name().to_owned());
            describe(column, value.as_deref())
        })
        .collect()
}
