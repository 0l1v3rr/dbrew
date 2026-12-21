use std::collections::HashMap;

use super::data_kind;
use crate::DriverError;
use crate::sql::{Results, Runs};
use dbrew_core::{DataKind, QueryColumn, QueryResult};
use futures_util::TryStreamExt;
use sqlx::postgres::types::Oid;
use sqlx::postgres::{PgColumn, PgRow};
use sqlx::{
    AssertSqlSafe, Column, ConnectOptions, Connection, Either, Executor, PgConnection, PgPool, Row,
    SqlSafeStr, Statement, ValueRef,
};

const SEVERAL_STATEMENTS: &str = "multiple commands into a prepared statement";

const OPEN_TRANSACTION: &str = "SELECT txid_current_if_assigned() IS NOT NULL";

const TYPES: &str = "SELECT t.oid, format_type(t.oid, NULL) AS data_type, \
            t.typcategory::text AS category, t.typname::text AS type_name \
     FROM pg_type t WHERE t.oid = ANY($1)";

#[derive(sqlx::FromRow)]
struct TypeRow {
    oid: Oid,
    data_type: String,
    category: String,
    type_name: String,
}

/// Runs the SQL on a connection of its own and closes it, so nothing the SQL sets (a search
/// path, a role, an open transaction) reaches the queries the app runs itself.
pub(super) async fn run(
    pool: &PgPool,
    runs: &Runs<i32>,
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
    connection: &mut PgConnection,
    runs: &Runs<i32>,
    run_id: &str,
    sql: &str,
) -> Result<QueryResult, DriverError> {
    register(connection, runs, run_id).await?;
    run_on(connection, sql).await
}

async fn register(
    connection: &mut PgConnection,
    runs: &Runs<i32>,
    run_id: &str,
) -> Result<(), DriverError> {
    let process: i32 = sqlx::query_scalar("SELECT pg_backend_pid()")
        .fetch_one(&mut *connection)
        .await?;
    runs.start(run_id, process).await;
    Ok(())
}

/// Runs one statement in a read-only transaction, on a connection of its own that is closed
/// afterwards, which rolls the transaction back.
pub(super) async fn run_read_only(
    pool: &PgPool,
    runs: &Runs<i32>,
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
    connection: &mut PgConnection,
    runs: &Runs<i32>,
    run_id: &str,
    sql: &str,
) -> Result<QueryResult, DriverError> {
    register(connection, runs, run_id).await?;
    sqlx::raw_sql("BEGIN READ ONLY")
        .execute(&mut *connection)
        .await?;
    // Preparing takes one statement only, by the server's own parser. Without this check
    // "COMMIT; DELETE ..." would end the read-only transaction and then write.
    connection
        .prepare(AssertSqlSafe(sql).into_sql_str())
        .await
        .map_err(|error| match error {
            sqlx::Error::Database(error) if error.message().contains(SEVERAL_STATEMENTS) => {
                DriverError::SeveralStatements
            }
            other => other.into(),
        })?;
    run_on(connection, sql).await
}

/// Asks the server to cancel the run. The run itself then ends with the server's error.
pub(super) async fn stop(pool: &PgPool, runs: &Runs<i32>, run_id: &str) -> Result<(), DriverError> {
    let Some(process) = runs.session(run_id).await else {
        return Ok(());
    };
    // Not a connection of the pool: runs can hold all of them.
    let mut connection = pool.connect_options().connect().await?;
    let stopped = sqlx::query("SELECT pg_cancel_backend($1)")
        .bind(process)
        .execute(&mut connection)
        .await;
    let _ = connection.close().await;
    stopped?;
    Ok(())
}

async fn run_on(connection: &mut PgConnection, sql: &str) -> Result<QueryResult, DriverError> {
    let mut results: Results<PgColumn> = Results::default();
    // The simple query protocol: any number of statements, and every value arrives as text.
    let mut stream = sqlx::raw_sql(AssertSqlSafe(sql)).fetch_many(&mut *connection);
    while let Some(item) = stream.try_next().await? {
        match item {
            Either::Left(done) => results.done(done.rows_affected()),
            Either::Right(row) => results.row(|| row.columns().to_vec(), || texts(&row))?,
        }
    }
    drop(stream);

    let open: bool = sqlx::query_scalar(OPEN_TRANSACTION)
        .fetch_one(&mut *connection)
        .await?;
    if open {
        return Err(DriverError::OpenTransaction);
    }

    // A statement that returned no rows did not say whether it has columns. Preparing it tells;
    // that fails for several statements, which then count as having none.
    if results.columns().is_empty()
        && let Ok(statement) = connection.prepare(AssertSqlSafe(sql).into_sql_str()).await
    {
        results.set_columns(statement.columns().to_vec());
    }

    let columns = describe(connection, results.columns()).await?;
    Ok(results.into_result(columns))
}

fn texts(row: &PgRow) -> Result<Vec<Option<String>>, DriverError> {
    (0..row.len())
        .map(|index| {
            let value = row.try_get_raw(index)?;
            if value.is_null() {
                return Ok(None);
            }
            match value.as_str() {
                Ok(text) => Ok(Some(text.to_owned())),
                Err(error) => Err(DriverError::Database(error.to_string())),
            }
        })
        .collect()
}

/// The server names the types: a simple query gives only their ids.
async fn describe(
    connection: &mut PgConnection,
    columns: &[PgColumn],
) -> Result<Vec<QueryColumn>, DriverError> {
    if columns.is_empty() {
        return Ok(Vec::new());
    }
    let oids: Vec<Oid> = columns
        .iter()
        .filter_map(|column| column.type_info().oid())
        .collect();
    let types: Vec<TypeRow> = sqlx::query_as(TYPES)
        .bind(oids)
        .fetch_all(&mut *connection)
        .await?;
    let types: HashMap<Oid, TypeRow> = types.into_iter().map(|row| (row.oid, row)).collect();

    Ok(columns
        .iter()
        .map(|column| {
            let found = column.type_info().oid().and_then(|oid| types.get(&oid));
            QueryColumn {
                name: column.name().to_owned(),
                data_type: found.map_or_else(String::new, |row| row.data_type.clone()),
                kind: found.map_or(DataKind::Other, |row| {
                    data_kind(&row.category, &row.type_name)
                }),
            }
        })
        .collect())
}
