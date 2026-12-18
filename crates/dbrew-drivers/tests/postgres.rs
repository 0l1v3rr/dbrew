//! Runs against the seeded PostgreSQL from `pnpm db:up`: `pnpm test:db`.

use std::collections::{BTreeMap, BTreeSet};

use std::sync::Arc;

use dbrew_core::{
    AiAccess, ColumnKey, Connection, ConnectionConfig, ConnectionSecrets, DataKind, Endpoint,
    Engine, FieldValue, QueryResult, ReadOnlyReason, RowChange, SchemaNode, SchemaNodeKind,
    ServerEndpoint, TablePage, TableQuery, TableSort,
};
use dbrew_drivers::{Driver, DriverError, Sessions, connect, test};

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
        ai_access: AiAccess::default(),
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

async fn driver_of(config: &ConnectionConfig) -> Arc<dyn Driver> {
    connect(Engine::Postgres, config, &password("dbrew"), None)
        .await
        .unwrap()
}

fn rows(limit: u32) -> TableQuery {
    TableQuery {
        columns: None,
        filter: String::new(),
        sort: Vec::new(),
        limit,
        offset: 0,
    }
}

async fn page_of(
    config: &ConnectionConfig,
    table: &str,
    query: &TableQuery,
) -> Result<TablePage, DriverError> {
    let driver = driver_of(config).await;
    let page = driver.table_page(table, query).await;
    driver.close().await;
    page
}

fn cells(page: &TablePage) -> Vec<Vec<Option<&str>>> {
    page.rows
        .iter()
        .map(|row| row.values.iter().map(Option::as_deref).collect())
        .collect()
}

fn texts(entries: &[(&str, Option<&str>)]) -> BTreeMap<String, Option<String>> {
    entries
        .iter()
        .map(|(name, value)| ((*name).to_owned(), value.map(str::to_owned)))
        .collect()
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn loads_the_first_rows_of_a_table_in_key_order() {
    let page = page_of(&shop(), "public.page_views", &rows(3))
        .await
        .unwrap();

    let keys: Vec<_> = page.rows.iter().map(|row| row.key.join(",")).collect();
    assert_eq!(
        (keys, page.has_more, page.estimated_rows, page.read_only),
        (
            vec!["1".to_owned(), "2".to_owned(), "3".to_owned()],
            true,
            Some(100_000.0),
            None
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn describes_the_columns_of_a_table() {
    let page = page_of(&shop(), "public.customers", &rows(1))
        .await
        .unwrap();

    let id = &page.columns[0];
    let country = &page.columns[3];
    assert_eq!(
        (
            id.name.as_str(),
            id.primary_key,
            id.has_default,
            id.kind,
            country.data_type.as_str(),
            country.nullable
        ),
        ("id", true, true, DataKind::Number, "character(2)", true)
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn treats_an_identity_that_is_generated_always_as_read_only() {
    let page = page_of(&shop(), "public.all_types", &rows(1))
        .await
        .unwrap();

    let id = &page.columns[0];
    assert_eq!((id.generated, id.has_default), (true, true));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn marks_foreign_key_columns() {
    let page = page_of(&shop(), "public.orders", &rows(1)).await.unwrap();

    let foreign: Vec<&str> = page
        .columns
        .iter()
        .filter(|column| column.foreign_key)
        .map(|column| column.name.as_str())
        .collect();
    assert_eq!(foreign, ["customer_id"]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn filters_sorts_and_reads_only_the_asked_columns() {
    let query = TableQuery {
        columns: Some(vec!["email".to_owned()]),
        filter: "id <= 3 AND email LIKE 'customer%'".to_owned(),
        sort: vec![TableSort {
            column: "id".to_owned(),
            descending: true,
        }],
        ..rows(2)
    };

    let page = page_of(&shop(), "public.customers", &query).await.unwrap();

    assert_eq!(
        (cells(&page), page.rows[0].key.clone(), page.has_more),
        (
            vec![
                vec![Some("customer3@example.com")],
                vec![Some("customer2@example.com")]
            ],
            vec!["3".to_owned()],
            true
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn opens_a_table_with_an_awkward_name() {
    let page = page_of(&shop(), "public.\"Weird Names\"", &rows(5)).await;

    assert!(page.is_ok(), "{page:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_filter_the_server_does_not_understand() {
    let query = TableQuery {
        filter: "no_such_column = 1".to_owned(),
        ..rows(5)
    };

    let error = page_of(&shop(), "public.customers", &query)
        .await
        .unwrap_err();

    assert_eq!(
        error.to_string(),
        "column \"no_such_column\" does not exist"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_a_filter_with_a_second_statement() {
    let query = TableQuery {
        filter: "id = 1; DELETE FROM customers".to_owned(),
        ..rows(5)
    };

    let error = page_of(&shop(), "public.customers", &query)
        .await
        .unwrap_err();

    assert!(matches!(error, DriverError::InvalidFilter(_)), "{error:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_filter_cannot_write() {
    let query = TableQuery {
        filter: "nextval('invoice_number_seq') > 0".to_owned(),
        ..rows(5)
    };

    let error = page_of(&shop(), "public.customers", &query)
        .await
        .unwrap_err();

    assert_eq!(
        error.to_string(),
        "cannot execute nextval() in a read-only transaction"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_table_that_does_not_exist() {
    let error = page_of(&shop(), "public.missing", &rows(5))
        .await
        .unwrap_err();

    assert_eq!(
        error,
        DriverError::UnknownTable("public.missing".to_owned())
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_why_rows_cannot_be_edited() {
    let read_only = config(54320, "dbrew_readonly", "shop");

    let reasons = [
        page_of(&shop(), "reporting.customer_revenue", &rows(1)).await,
        page_of(&shop(), "public.audit_log", &rows(1)).await,
        page_of(&read_only, "public.customers", &rows(1)).await,
    ]
    .map(|page| page.unwrap().read_only);

    assert_eq!(
        reasons,
        [
            Some(ReadOnlyReason::View),
            Some(ReadOnlyReason::NoPrimaryKey),
            Some(ReadOnlyReason::NoPermission)
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn inserts_updates_and_deletes_a_row() {
    let driver = driver_of(&shop()).await;
    let table = "public.customers";
    let mine = |email: &str| TableQuery {
        columns: Some(vec!["full_name".to_owned(), "country".to_owned()]),
        filter: format!("email = '{email}'"),
        ..rows(5)
    };
    let email = "driver-test@example.com";

    let insert = RowChange::Insert {
        values: texts(&[("email", Some(email)), ("full_name", Some("O'Brien"))]),
    };
    driver.apply_changes(table, &[insert]).await.unwrap();
    let inserted = driver.table_page(table, &mine(email)).await.unwrap();
    let key = inserted.rows[0].key.clone();
    let update = RowChange::Update {
        key: key.clone(),
        values: texts(&[("full_name", Some("Updated")), ("country", Some("HU"))]),
    };
    driver.apply_changes(table, &[update]).await.unwrap();
    let updated = driver.table_page(table, &mine(email)).await.unwrap();
    let delete = RowChange::Delete { key };
    driver.apply_changes(table, &[delete]).await.unwrap();
    let deleted = driver.table_page(table, &mine(email)).await.unwrap();
    driver.close().await;

    assert_eq!(
        (cells(&inserted), cells(&updated), deleted.rows.len()),
        (
            vec![vec![Some("O'Brien"), None]],
            vec![vec![Some("Updated"), Some("HU")]],
            0
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn saves_nothing_when_one_change_fails() {
    let driver = driver_of(&shop()).await;
    let table = "public.customers";
    let first = TableQuery {
        columns: Some(vec!["full_name".to_owned()]),
        filter: "id = 1".to_owned(),
        ..rows(1)
    };
    let before = driver.table_page(table, &first).await.unwrap();

    let changes = [
        RowChange::Update {
            key: vec!["1".to_owned()],
            values: texts(&[("full_name", Some("Should Not Stay"))]),
        },
        RowChange::Delete {
            key: vec!["-1".to_owned()],
        },
    ];
    let error = driver.apply_changes(table, &changes).await.unwrap_err();
    let after = driver.table_page(table, &first).await.unwrap();
    driver.close().await;

    assert_eq!(
        (error, cells(&after)),
        (DriverError::RowNotFound, cells(&before))
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_value_the_column_does_not_take() {
    let driver = driver_of(&shop()).await;
    let change = RowChange::Update {
        key: vec!["1".to_owned()],
        values: texts(&[("country", Some("HUN"))]),
    };

    let error = driver
        .apply_changes("public.customers", &[change])
        .await
        .unwrap_err();
    driver.close().await;

    assert_eq!(error.to_string(), "value too long for type character(2)");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_a_value_of_every_type_as_text() {
    let query = TableQuery {
        filter: "label = 'typical'".to_owned(),
        ..rows(1)
    };

    let page = page_of(&shop(), "public.all_types", &query).await.unwrap();

    let values = &page.rows[0].values;
    assert!(
        values.len() == page.columns.len() && values.iter().all(Option::is_some),
        "{values:?}"
    );
}

async fn run(sql: &str) -> Result<QueryResult, DriverError> {
    let driver = driver_of(&shop()).await;
    let result = driver.run_query("run", sql).await;
    driver.close().await;
    result
}

fn names(result: &QueryResult) -> Vec<&str> {
    result
        .columns
        .iter()
        .map(|column| column.name.as_str())
        .collect()
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn runs_a_query_and_returns_its_rows_as_text() {
    let result = run("SELECT 1 AS one, NULL::text AS nothing, now()::date > '2020-01-01' AS late")
        .await
        .unwrap();

    assert_eq!(
        (names(&result), &result.rows, result.truncated),
        (
            vec!["one", "nothing", "late"],
            &vec![vec![Some("1".to_owned()), None, Some("t".to_owned())]],
            false
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn names_the_type_of_every_query_column() {
    let result = run("SELECT id, status, public_id, placed_at FROM orders LIMIT 1")
        .await
        .unwrap();

    let types: Vec<_> = result
        .columns
        .iter()
        .map(|column| (column.data_type.as_str(), column.kind))
        .collect();
    assert_eq!(
        types,
        [
            ("bigint", DataKind::Number),
            ("order_status", DataKind::Text),
            ("uuid", DataKind::Other),
            ("timestamp with time zone", DataKind::Date),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn keeps_the_columns_of_a_query_without_rows() {
    let result = run("SELECT id, email FROM customers WHERE false")
        .await
        .unwrap();

    assert_eq!(
        (names(&result), result.rows.len()),
        (vec!["id", "email"], 0)
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn keeps_columns_with_the_same_name_apart() {
    let result = run("SELECT 1 AS id, 2 AS id").await.unwrap();

    assert_eq!(
        (names(&result), &result.rows),
        (
            vec!["id", "id"],
            &vec![vec![Some("1".to_owned()), Some("2".to_owned())]]
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn counts_the_rows_a_statement_changed() {
    let result = run("CREATE TEMP TABLE scratch (n int); \
         INSERT INTO scratch VALUES (1), (2), (3); \
         DELETE FROM scratch WHERE n > 1")
    .await
    .unwrap();

    assert_eq!((result.columns.len(), result.rows_affected), (0, 5));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn returns_the_rows_of_the_last_statement_that_has_some() {
    let result = run("SELECT 1 AS first; SELECT 2 AS second; SET search_path TO public")
        .await
        .unwrap();

    assert_eq!(
        (names(&result), &result.rows),
        (vec!["second"], &vec![vec![Some("2".to_owned())]])
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn leaves_out_the_rows_over_the_limit() {
    let result = run("SELECT generate_series(1, 10001)").await.unwrap();

    assert_eq!(
        (result.rows.len(), result.truncated),
        (QueryResult::MAX_ROWS, true)
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_sql_the_server_refuses() {
    let error = run("SELECT * FROM nowhere").await.unwrap_err();

    assert_eq!(error.to_string(), "relation \"nowhere\" does not exist");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn changes_nothing_when_a_later_statement_fails() {
    let driver = driver_of(&shop()).await;
    let count = "SELECT count(*) FROM categories";
    let before = driver.run_query("run", count).await.unwrap();

    let failed = driver
        .run_query("run", "DELETE FROM categories; SELECT 1 / 0")
        .await;

    let after = driver.run_query("run", count).await.unwrap();
    driver.close().await;
    assert_eq!((failed.is_err(), after.rows), (true, before.rows));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_sql_that_leaves_a_transaction_open() {
    let error = run("BEGIN; CREATE TEMP TABLE scratch (n int)")
        .await
        .unwrap_err();

    assert_eq!(error, DriverError::OpenTransaction);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn stops_a_running_query() {
    let driver = driver_of(&shop()).await;
    let running = tokio::spawn({
        let driver = Arc::clone(&driver);
        async move { driver.run_query("slow", "SELECT pg_sleep(30)").await }
    });
    tokio::time::sleep(std::time::Duration::from_millis(500)).await;

    driver.stop_query("slow").await.unwrap();

    let error = running.await.unwrap().unwrap_err();
    driver.close().await;
    assert_eq!(
        error,
        DriverError::Database("canceling statement due to user request".to_owned())
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn leaves_a_run_that_ended_alone_when_asked_to_stop_it() {
    let driver = driver_of(&shop()).await;
    driver.run_query("done", "SELECT 1").await.unwrap();

    let stopped = driver.stop_query("done").await;

    driver.close().await;
    assert_eq!(stopped, Ok(()));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn keeps_a_setting_of_one_run_out_of_the_next() {
    let driver = driver_of(&shop()).await;
    driver
        .run_query("run", "SET statement_timeout TO '1234ms'")
        .await
        .unwrap();

    let mut timeouts = Vec::new();
    for _ in 0..5 {
        let result = driver
            .run_query("run", "SHOW statement_timeout")
            .await
            .unwrap();
        timeouts.extend(result.rows.into_iter().flatten().flatten());
    }
    driver.close().await;

    assert!(timeouts.iter().all(|value| value == "0"), "{timeouts:?}");
}

async fn read_only(sql: &str) -> Result<QueryResult, DriverError> {
    let driver = driver_of(&shop()).await;
    let result = driver.run_read_only("run", sql).await;
    driver.close().await;
    result
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_returns_rows_as_text() {
    let result = read_only("SELECT 1 AS one, NULL::text AS nothing")
        .await
        .unwrap();

    assert_eq!(
        (names(&result), &result.rows),
        (
            vec!["one", "nothing"],
            &vec![vec![Some("1".to_owned()), None]]
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_refuses_every_kind_of_write() {
    let writes = [
        "DELETE FROM categories",
        "UPDATE categories SET name = name",
        "INSERT INTO tags (name) VALUES ('nope')",
        "WITH gone AS (DELETE FROM categories RETURNING 1) SELECT count(*) FROM gone",
        "CREATE TABLE nope (n int)",
        "TRUNCATE categories CASCADE",
    ];

    for sql in writes {
        let error = read_only(sql).await.unwrap_err().to_string();

        assert!(error.contains("read-only transaction"), "{sql}: {error}");
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_cannot_end_its_transaction_and_then_write() {
    let driver = driver_of(&shop()).await;
    let count = "SELECT count(*) FROM categories";
    let before = driver.run_read_only("run", count).await.unwrap();

    let escapes = [
        "COMMIT; DELETE FROM categories",
        "ROLLBACK; DELETE FROM categories",
        "SET TRANSACTION READ WRITE; DELETE FROM categories",
        "SELECT 1; DELETE FROM categories",
    ];
    for sql in escapes {
        let error = driver.run_read_only("run", sql).await.unwrap_err();

        assert_eq!(error, DriverError::SeveralStatements, "{sql}");
    }

    let after = driver.run_read_only("run", count).await.unwrap();
    driver.close().await;
    assert_eq!(after.rows, before.rows);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_cannot_turn_writes_on_inside_one_statement() {
    let driver = driver_of(&shop()).await;
    let count = "SELECT count(*) FROM tags";
    let before = driver.run_read_only("run", count).await.unwrap();
    let insert = "INSERT INTO tags (name) VALUES ('escaped')";

    let escapes = [
        format!("DO $$ BEGIN SET TRANSACTION READ WRITE; {insert}; END $$"),
        format!("DO $$ BEGIN SET LOCAL transaction_read_only TO off; {insert}; END $$"),
        format!(
            "DO $$ BEGIN PERFORM set_config('transaction_read_only', 'off', true); {insert}; END $$"
        ),
        format!("DO $$ BEGIN COMMIT; {insert}; END $$"),
        format!("DO $$ BEGIN ROLLBACK; {insert}; END $$"),
    ];
    for sql in &escapes {
        let result = driver.run_read_only("run", sql).await;

        assert!(result.is_err(), "{sql}");
    }

    let after = driver.run_read_only("run", count).await.unwrap();
    driver.close().await;
    assert_eq!(after.rows, before.rows);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_leaves_nothing_behind_for_the_next_run() {
    let driver = driver_of(&shop()).await;
    driver
        .run_read_only("run", "SET default_transaction_read_only TO off")
        .await
        .unwrap();
    driver.run_read_only("run", "COMMIT").await.unwrap();

    let error = driver
        .run_read_only("run", "DELETE FROM categories")
        .await
        .unwrap_err()
        .to_string();

    driver.close().await;
    assert!(error.contains("read-only transaction"), "{error}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_foreign_keys_with_the_table_they_point_to() {
    let driver = driver_of(&shop()).await;

    let keys = driver.foreign_keys().await.unwrap();

    driver.close().await;
    let key = keys
        .iter()
        .find(|key| key.table == "public.products")
        .unwrap();
    assert_eq!(
        (
            key.columns.as_slice(),
            key.references.as_str(),
            key.referenced_columns.as_slice()
        ),
        (
            ["category_id".to_owned()].as_slice(),
            "public.categories",
            ["id".to_owned()].as_slice()
        )
    );
}
