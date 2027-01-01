//! Helpers for the tests against the seeded databases from `pnpm db:up`.

// Every test file compiles this module on its own and uses only some of it.
#![allow(dead_code)]

use std::collections::{BTreeMap, BTreeSet};
use std::ops::Deref;
use std::sync::Arc;

use dbrew_core::{
    ConnectionConfig, ConnectionSecrets, Endpoint, Engine, FieldValue, QueryResult, RowChange,
    SchemaNode, ServerEndpoint, TablePage, TableQuery,
};
use dbrew_drivers::{Driver, DriverError, SqlDriver, connect, test};

/// An open connection of an engine that speaks SQL, with the methods of both driver traits.
#[derive(Clone)]
pub struct SqlConnection(pub Arc<dyn Driver>);

impl SqlConnection {
    pub async fn schema(&self) -> Result<Vec<SchemaNode>, DriverError> {
        self.0.schema().await
    }

    pub async fn run_query(&self, run_id: &str, sql: &str) -> Result<QueryResult, DriverError> {
        self.0.run_query(run_id, sql).await
    }

    pub async fn run_read_only(&self, run_id: &str, sql: &str) -> Result<QueryResult, DriverError> {
        self.0.run_read_only(run_id, sql).await
    }

    pub async fn stop_query(&self, run_id: &str) -> Result<(), DriverError> {
        self.0.stop_query(run_id).await
    }

    pub async fn close(&self) {
        self.0.close().await;
    }
}

impl Deref for SqlConnection {
    type Target = dyn SqlDriver;

    fn deref(&self) -> &Self::Target {
        self.0.sql().unwrap()
    }
}

/// A seeded test server. Every one has the `shop` database and the users `dbrew` and
/// `dbrew_readonly`, all with the password `dbrew`.
pub struct Server {
    pub engine: Engine,
    pub port: u16,
}

impl Server {
    /// A connection as `user`, to `database` when it is not empty.
    pub fn config(&self, user: &str, database: &str) -> ConnectionConfig {
        let mut values = BTreeMap::from([("user".to_owned(), FieldValue::Text(user.to_owned()))]);
        if !database.is_empty() {
            values.insert("database".to_owned(), FieldValue::Text(database.to_owned()));
        }
        ConnectionConfig {
            endpoint: Endpoint::Server(ServerEndpoint {
                host: "localhost".to_owned(),
                port: self.port,
                ssh: None,
            }),
            auth_method: Some("password".to_owned()),
            values,
            saved_secrets: BTreeSet::new(),
        }
    }

    pub fn shop(&self) -> ConnectionConfig {
        self.config("dbrew", "shop")
    }

    pub async fn driver(&self, config: &ConnectionConfig) -> SqlConnection {
        let driver = connect(self.engine, config, &password("dbrew"), None)
            .await
            .unwrap();
        SqlConnection(driver)
    }

    pub async fn test_error(&self, config: &ConnectionConfig, secret: &str) -> DriverError {
        test(self.engine, config, &password(secret), None)
            .await
            .unwrap_err()
    }

    pub async fn schema(&self, config: &ConnectionConfig) -> Vec<SchemaNode> {
        let driver = self.driver(config).await;
        let schema = driver.schema().await.unwrap();
        driver.close().await;
        schema
    }

    pub async fn page(
        &self,
        config: &ConnectionConfig,
        table: &str,
        query: &TableQuery,
    ) -> Result<TablePage, DriverError> {
        let driver = self.driver(config).await;
        let page = driver.table_page(table, query).await;
        driver.close().await;
        page
    }

    /// Runs SQL on `shop` as `dbrew`.
    pub async fn run(&self, sql: &str) -> Result<QueryResult, DriverError> {
        let driver = self.driver(&self.shop()).await;
        let result = driver.run_query("run", sql).await;
        driver.close().await;
        result
    }

    /// Runs SQL read-only on `shop` as `dbrew`.
    pub async fn read_only(&self, sql: &str) -> Result<QueryResult, DriverError> {
        let driver = self.driver(&self.shop()).await;
        let result = driver.run_read_only("run", sql).await;
        driver.close().await;
        result
    }
}

pub fn password(value: &str) -> ConnectionSecrets {
    ConnectionSecrets([("password".to_owned(), value.to_owned())].into())
}

pub fn child<'a>(nodes: &'a [SchemaNode], label: &str) -> &'a SchemaNode {
    nodes
        .iter()
        .find(|node| node.label == label)
        .unwrap_or_else(|| panic!("no node {label}"))
}

pub fn labels(nodes: &[SchemaNode]) -> Vec<&str> {
    nodes.iter().map(|node| node.label.as_str()).collect()
}

/// The first `limit` rows of a table, in key order.
pub fn rows(limit: u32) -> TableQuery {
    TableQuery {
        columns: None,
        filter: String::new(),
        sort: Vec::new(),
        limit,
        offset: 0,
    }
}

pub fn cells(page: &TablePage) -> Vec<Vec<Option<&str>>> {
    page.rows
        .iter()
        .map(|row| row.values.iter().map(Option::as_deref).collect())
        .collect()
}

pub fn texts(entries: &[(&str, Option<&str>)]) -> BTreeMap<String, Option<String>> {
    entries
        .iter()
        .map(|(name, value)| ((*name).to_owned(), value.map(str::to_owned)))
        .collect()
}

pub fn names(result: &QueryResult) -> Vec<&str> {
    result
        .columns
        .iter()
        .map(|column| column.name.as_str())
        .collect()
}

/// Runs the SQL that is shown for row changes and gives the rows it leaves. `table` has the columns
/// `id`, `note` and `data`, and is empty.
pub async fn run_shown_changes(
    driver: &SqlConnection,
    table: &str,
    note: &str,
    data: &str,
) -> Vec<Vec<Option<String>>> {
    let insert = |id: &str| RowChange::Insert {
        values: texts(&[("id", Some(id)), ("note", Some(note)), ("data", Some(data))]),
    };
    let changes = [
        insert("1"),
        insert("2"),
        insert("3"),
        RowChange::Update {
            key: vec!["2".to_owned()],
            values: texts(&[("note", None), ("data", None)]),
        },
        RowChange::Delete {
            key: vec!["3".to_owned()],
        },
    ];

    let sql = driver.changes_sql(table, &changes).await.unwrap();
    driver.run_query("shown", &sql).await.unwrap();

    let page = driver.table_page(table, &rows(10)).await.unwrap();
    page.rows.into_iter().map(|row| row.values).collect()
}

/// A text that a literal gets wrong when it does not escape it.
pub const NASTY: &str = "O'Brien \\' \\n \\\\ -- ; $1 ? \n\u{e1}";

/// The rows `run_shown_changes` leaves when every value arrived as it is.
pub fn shown_rows(data: &str) -> Vec<Vec<Option<String>>> {
    vec![
        vec![
            Some("1".to_owned()),
            Some(NASTY.to_owned()),
            Some(data.to_owned()),
        ],
        vec![Some("2".to_owned()), None, None],
    ]
}

/// Saves every value the columns of `table` offer, one after the other, and gives for each column
/// the values that were offered and the ones that came back. The table has an `id` and no rows.
pub async fn save_offered_values(
    driver: &SqlConnection,
    table: &str,
) -> Vec<(String, Vec<String>, Vec<String>)> {
    let columns = driver.table_page(table, &rows(1)).await.unwrap().columns;
    let mut saved = Vec::new();
    for column in columns {
        let Some(offered) = column.values else {
            continue;
        };
        let mut came_back = Vec::new();
        for value in &offered {
            let id = vec!["1".to_owned()];
            let insert = RowChange::Insert {
                values: texts(&[("id", Some("1")), (&column.name, Some(value))]),
            };
            driver.apply_changes(table, &[insert]).await.unwrap();
            let query = TableQuery {
                columns: Some(vec![column.name.clone()]),
                ..rows(1)
            };
            let page = driver.table_page(table, &query).await.unwrap();
            came_back.extend(page.rows.into_iter().flat_map(|row| row.values).flatten());
            let delete = RowChange::Delete { key: id };
            driver.apply_changes(table, &[delete]).await.unwrap();
        }
        saved.push((column.name, offered, came_back));
    }
    saved
}

/// What `save_offered_values` gives for a column when every value came back as it was.
pub fn offered(column: &str, values: &[&str]) -> (String, Vec<String>, Vec<String>) {
    let values: Vec<String> = values.iter().map(|value| (*value).to_owned()).collect();
    (column.to_owned(), values.clone(), values)
}
