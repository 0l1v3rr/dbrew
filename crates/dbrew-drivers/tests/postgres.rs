//! Runs against the seeded PostgreSQL from `pnpm db:up`: `pnpm test:db`.

use std::collections::{BTreeMap, BTreeSet};

use dbrew_core::{
    ColumnKey, Connection, ConnectionConfig, ConnectionSecrets, DataKind, Endpoint, Engine,
    FieldValue, SchemaNode, SchemaNodeKind, ServerEndpoint,
};
use dbrew_drivers::{DriverError, Sessions, connect, test};

fn config(port: u16, user: &str, database: &str) -> ConnectionConfig {
    ConnectionConfig {
        endpoint: Endpoint::Server(ServerEndpoint {
            host: "localhost".to_owned(),
            port,
            ssh: None,
        }),
        auth_method: Some("password".to_owned()),
        values: BTreeMap::from([
            ("database".to_owned(), FieldValue::Text(database.to_owned())),
            ("user".to_owned(), FieldValue::Text(user.to_owned())),
        ]),
        saved_secrets: BTreeSet::new(),
    }
}

fn shop() -> ConnectionConfig {
    config(54320, "dbrew", "shop")
}

fn password(value: &str) -> ConnectionSecrets {
    ConnectionSecrets([("password".to_owned(), value.to_owned())].into())
}

async fn schema_of(config: &ConnectionConfig) -> Vec<SchemaNode> {
    let driver = connect(Engine::Postgres, config, &password("dbrew"), None)
        .await
        .unwrap();
    let schema = driver.schema().await.unwrap();
    driver.close().await;
    schema
}

async fn error_of(config: &ConnectionConfig, secret: &str) -> DriverError {
    test(Engine::Postgres, config, &password(secret), None)
        .await
        .unwrap_err()
}

fn child<'a>(nodes: &'a [SchemaNode], label: &str) -> &'a SchemaNode {
    nodes
        .iter()
        .find(|node| node.label == label)
        .unwrap_or_else(|| panic!("no node {label}"))
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_the_server_version_when_the_test_succeeds() {
    let result = test(Engine::Postgres, &shop(), &password("dbrew"), None)
        .await
        .unwrap();

    assert!(result.server.starts_with("PostgreSQL 18"), "{result:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_wrong_password_with_the_message_of_the_server() {
    let error = error_of(&shop(), "wrong").await;

    assert_eq!(
        error.to_string(),
        "password authentication failed for user \"dbrew\""
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_an_unknown_database() {
    let error = error_of(&config(54320, "dbrew", "missing"), "dbrew").await;

    assert_eq!(error.to_string(), "database \"missing\" does not exist");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_closed_port_at_once() {
    let error = error_of(&config(54329, "dbrew", "shop"), "dbrew").await;

    assert!(
        matches!(&error, DriverError::Unreachable { address, .. } if address == "localhost:54329"),
        "{error:?}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_schemas_of_the_database() {
    let schema = schema_of(&shop()).await;

    let labels: Vec<_> = schema.iter().map(|node| node.label.as_str()).collect();
    assert_eq!(labels, ["inventory", "public", "reporting"]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_columns_with_their_type_and_keys() {
    let schema = schema_of(&shop()).await;

    let orders = child(&child(&schema, "public").children, "orders");
    let id = child(&orders.children, "id");
    let customer = child(&orders.children, "customer_id");
    assert_eq!(
        (id.kind, customer.kind, customer.id.as_str()),
        (
            SchemaNodeKind::Column {
                data: DataKind::Number,
                key: Some(ColumnKey::Primary)
            },
            SchemaNodeKind::Column {
                data: DataKind::Number,
                key: Some(ColumnKey::Foreign)
            },
            "public.orders.customer_id"
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn puts_views_and_functions_in_folders() {
    let schema = schema_of(&shop()).await;

    let views = child(&child(&schema, "reporting").children, "Views");
    let functions = child(&child(&schema, "public").children, "Functions");
    assert_eq!(
        (
            child(&views.children, "monthly_sales").detail.as_deref(),
            child(&functions.children, "log_price_change").id.as_str()
        ),
        (Some("materialized"), "public.log_price_change()")
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn quotes_awkward_names_in_node_ids() {
    let schema = schema_of(&shop()).await;

    let public = &child(&schema, "public").children;
    assert_eq!(
        (
            child(public, "Weird Names").id.as_str(),
            child(public, "order").id.as_str()
        ),
        ("public.\"Weird Names\"", "public.\"order\"")
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn connects_as_the_read_only_user_to_another_database() {
    let schema = schema_of(&config(54320, "dbrew_readonly", "playground")).await;

    assert!(schema.iter().any(|node| node.label == "public"));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn keeps_a_session_until_it_is_closed() {
    let sessions = Sessions::default();
    let connection = Connection {
        id: "c1".to_owned(),
        project_id: None,
        name: None,
        engine: Engine::Postgres,
        environment: None,
        config: shop(),
    };
    sessions
        .open(&connection, &password("dbrew"), None)
        .await
        .unwrap();

    let while_open = sessions.schema("c1").await.map(|schema| schema.len());
    sessions.close("c1").await;
    let after_close = sessions.schema("c1").await;

    assert_eq!(
        (while_open, after_close),
        (Ok(3), Err(DriverError::NotConnected("c1".to_owned())))
    );
}
