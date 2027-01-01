//! Runs against the seeded PostgreSQL from `pnpm db:up`: `pnpm test:db`.

use dbrew_core::{
    AiAccess, ColumnInput, ColumnKey, ColumnUse, Connection, DataKind, Engine, ForeignKeyInput,
    IndexInput, IndexKind, Property, QueryResult, ReadOnlyReason, ReferentialAction, RelationKind,
    RelationSummary, RoutineKind, RowChange, SchemaNodeKind, SchemaStructure, StructureChange,
    TableQuery, TableSort,
};
use dbrew_drivers::{DriverError, Sessions, test};

mod common;

use common::{
    NASTY, Server, SqlConnection, cells, child, names, offered, password, rows, run_shown_changes,
    save_offered_values, shown_rows, texts,
};

const DB: Server = Server {
    engine: Engine::Postgres,
    port: 54320,
};

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_the_server_version_when_the_test_succeeds() {
    let result = test(Engine::Postgres, &DB.shop(), &password("dbrew"), None)
        .await
        .unwrap();

    assert!(result.server.starts_with("PostgreSQL 18"), "{result:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_wrong_password_with_the_message_of_the_server() {
    let error = DB.test_error(&DB.shop(), "wrong").await;

    assert_eq!(
        error.to_string(),
        "password authentication failed for user \"dbrew\""
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_an_unknown_database() {
    let error = DB.test_error(&DB.config("dbrew", "missing"), "dbrew").await;

    assert_eq!(error.to_string(), "database \"missing\" does not exist");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_closed_port_at_once() {
    let closed = Server { port: 54329, ..DB };
    let error = closed.test_error(&closed.shop(), "dbrew").await;

    assert!(
        matches!(&error, DriverError::Unreachable { address, .. } if address == "localhost:54329"),
        "{error:?}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_schemas_of_the_database() {
    let schema = DB.schema(&DB.shop()).await;

    let labels: Vec<_> = schema.iter().map(|node| node.label.as_str()).collect();
    assert_eq!(labels, ["inventory", "public", "reporting"]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_columns_with_their_type_and_keys() {
    let schema = DB.schema(&DB.shop()).await;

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
    let schema = DB.schema(&DB.shop()).await;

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
    let schema = DB.schema(&DB.shop()).await;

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
    let schema = DB.schema(&DB.config("dbrew_readonly", "playground")).await;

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
        config: DB.shop(),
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

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn loads_the_first_rows_of_a_table_in_key_order() {
    let page = DB
        .page(&DB.shop(), "public.page_views", &rows(3))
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
    let page = DB
        .page(&DB.shop(), "public.customers", &rows(1))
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
    let page = DB
        .page(&DB.shop(), "public.all_types", &rows(1))
        .await
        .unwrap();

    let id = &page.columns[0];
    assert_eq!((id.generated, id.has_default), (true, true));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn marks_foreign_key_columns() {
    let page = DB
        .page(&DB.shop(), "public.orders", &rows(1))
        .await
        .unwrap();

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

    let page = DB
        .page(&DB.shop(), "public.customers", &query)
        .await
        .unwrap();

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
    let page = DB
        .page(&DB.shop(), "public.\"Weird Names\"", &rows(5))
        .await;

    assert!(page.is_ok(), "{page:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_filter_the_server_does_not_understand() {
    let query = TableQuery {
        filter: "no_such_column = 1".to_owned(),
        ..rows(5)
    };

    let error = DB
        .page(&DB.shop(), "public.customers", &query)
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

    let error = DB
        .page(&DB.shop(), "public.customers", &query)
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

    let error = DB
        .page(&DB.shop(), "public.customers", &query)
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
    let error = DB
        .page(&DB.shop(), "public.missing", &rows(5))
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
    let read_only = DB.config("dbrew_readonly", "shop");

    let reasons = [
        DB.page(&DB.shop(), "reporting.customer_revenue", &rows(1))
            .await,
        DB.page(&DB.shop(), "public.audit_log", &rows(1)).await,
        DB.page(&read_only, "public.customers", &rows(1)).await,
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
    let driver = DB.driver(&DB.shop()).await;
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
async fn shows_row_changes_as_sql_that_does_the_same() {
    let driver = DB.driver(&DB.shop()).await;
    driver
        .run_query(
            "create",
            "DROP TABLE IF EXISTS preview_scratch; \
             CREATE TABLE preview_scratch (id bigint PRIMARY KEY, note text, data bytea)",
        )
        .await
        .unwrap();

    let left = run_shown_changes(&driver, "public.preview_scratch", NASTY, "\\xcafe").await;
    driver
        .run_query("drop", "DROP TABLE preview_scratch")
        .await
        .unwrap();
    driver.close().await;

    assert_eq!(left, shown_rows("\\xcafe"));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn offers_the_values_an_enum_and_a_boolean_take() {
    let driver = DB.driver(&DB.shop()).await;
    driver
        .run_query(
            "create",
            "DROP TABLE IF EXISTS values_scratch; \
             CREATE TABLE values_scratch (id int PRIMARY KEY, mood public.mood, flag boolean, note text)",
        )
        .await
        .unwrap();

    let saved = save_offered_values(&driver, "public.values_scratch").await;
    driver
        .run_query("drop", "DROP TABLE values_scratch")
        .await
        .unwrap();
    driver.close().await;

    assert_eq!(
        saved,
        [
            offered("mood", &["sad", "ok", "happy"]),
            offered("flag", &["true", "false"])
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn saves_nothing_when_one_change_fails() {
    let driver = DB.driver(&DB.shop()).await;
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
    let driver = DB.driver(&DB.shop()).await;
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

    let page = DB
        .page(&DB.shop(), "public.all_types", &query)
        .await
        .unwrap();

    let values = &page.rows[0].values;
    assert!(
        values.len() == page.columns.len() && values.iter().all(Option::is_some),
        "{values:?}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn runs_a_query_and_returns_its_rows_as_text() {
    let result = DB
        .run("SELECT 1 AS one, NULL::text AS nothing, now()::date > '2020-01-01' AS late")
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
    let result = DB
        .run("SELECT id, status, public_id, placed_at FROM orders LIMIT 1")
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
    let result = DB
        .run("SELECT id, email FROM customers WHERE false")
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
    let result = DB.run("SELECT 1 AS id, 2 AS id").await.unwrap();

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
    let result = DB
        .run(
            "CREATE TEMP TABLE scratch (n int); \
         INSERT INTO scratch VALUES (1), (2), (3); \
         DELETE FROM scratch WHERE n > 1",
        )
        .await
        .unwrap();

    assert_eq!((result.columns.len(), result.rows_affected), (0, 5));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn returns_the_rows_of_the_last_statement_that_has_some() {
    let result = DB
        .run("SELECT 1 AS first; SELECT 2 AS second; SET search_path TO public")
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
    let result = DB.run("SELECT generate_series(1, 10001)").await.unwrap();

    assert_eq!(
        (result.rows.len(), result.truncated),
        (QueryResult::MAX_ROWS, true)
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_sql_the_server_refuses() {
    let error = DB.run("SELECT * FROM nowhere").await.unwrap_err();

    assert_eq!(error.to_string(), "relation \"nowhere\" does not exist");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn changes_nothing_when_a_later_statement_fails() {
    let driver = DB.driver(&DB.shop()).await;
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
    let error = DB
        .run("BEGIN; CREATE TEMP TABLE scratch (n int)")
        .await
        .unwrap_err();

    assert_eq!(error, DriverError::OpenTransaction);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn stops_a_running_query() {
    let driver = DB.driver(&DB.shop()).await;
    let running = tokio::spawn({
        let driver = driver.clone();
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
    let driver = DB.driver(&DB.shop()).await;
    driver.run_query("done", "SELECT 1").await.unwrap();

    let stopped = driver.stop_query("done").await;

    driver.close().await;
    assert_eq!(stopped, Ok(()));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn keeps_a_setting_of_one_run_out_of_the_next() {
    let driver = DB.driver(&DB.shop()).await;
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

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_returns_rows_as_text() {
    let result = DB
        .read_only("SELECT 1 AS one, NULL::text AS nothing")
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
        let error = DB.read_only(sql).await.unwrap_err().to_string();

        assert!(error.contains("read-only transaction"), "{sql}: {error}");
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_cannot_end_its_transaction_and_then_write() {
    let driver = DB.driver(&DB.shop()).await;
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
    let driver = DB.driver(&DB.shop()).await;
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
    let driver = DB.driver(&DB.shop()).await;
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
async fn tells_whether_a_foreign_key_is_unique_and_whether_it_takes_null() {
    let driver = DB.driver(&DB.shop()).await;

    let keys = driver.foreign_keys().await.unwrap();

    driver.close().await;
    let found: Vec<_> = ["inventory.products", "public.products", "public.orders"]
        .into_iter()
        .map(|table| {
            let key = keys.iter().find(|key| key.table == table).unwrap();
            (table, key.unique, key.nullable)
        })
        .collect();
    assert_eq!(
        found,
        [
            ("inventory.products", true, false),
            ("public.products", false, true),
            ("public.orders", false, false),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn tells_which_columns_take_null_are_unique_or_indexed_and_how_many_rows_a_table_has() {
    let driver = DB.driver(&DB.shop()).await;

    let tables = driver.table_details().await.unwrap();

    driver.close().await;
    let table = |id: &str| tables.iter().find(|table| table.table == id).unwrap();
    let column = |id: &str, name: &str| {
        let column = table(id)
            .columns
            .iter()
            .find(|column| column.name == name)
            .unwrap();
        (column.nullable, column.unique, column.indexed)
    };
    assert_eq!(
        [
            column("public.customers", "email"),
            column("public.customers", "country"),
            column("public.orders", "customer_id"),
            column("public.orders", "placed_at"),
            column("public.defaults_and_constraints", "code"),
            column("public.defaults_and_constraints", "region"),
        ],
        [
            (false, true, true),
            (true, false, false),
            (false, false, true),
            (false, false, false),
            (false, false, true),
            (false, false, false),
        ]
    );
    assert_eq!(table("public.page_views").rows, Some(100_000.0));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_foreign_keys_with_the_table_they_point_to() {
    let driver = DB.driver(&DB.shop()).await;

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

fn relation<'a>(structure: &'a SchemaStructure, name: &str) -> &'a RelationSummary {
    structure
        .relations
        .iter()
        .find(|relation| relation.name == name)
        .unwrap_or_else(|| panic!("no relation {name}"))
}

fn allowed(relation: &RelationSummary) -> (bool, bool, bool) {
    (relation.can_drop, relation.can_truncate, relation.can_alter)
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_relations_of_a_schema_with_their_sizes_and_comments() {
    let driver = DB.driver(&DB.shop()).await;

    let public = driver.schema_structure("public").await.unwrap();
    let reporting = driver.schema_structure("reporting").await.unwrap();

    driver.close().await;
    let customers = relation(&public, "customers");
    assert_eq!(
        (
            customers.id.as_str(),
            customers.kind,
            customers.comment.as_deref(),
            customers.data_bytes > Some(0.0),
            customers.index_bytes > Some(0.0),
        ),
        (
            "public.customers",
            RelationKind::Table,
            Some("Everyone who signed up, with or without orders."),
            true,
            true
        )
    );
    assert_eq!(relation(&public, "page_views").rows, Some(100_000.0));
    assert_eq!(
        [
            relation(&public, "metrics").detail.as_deref(),
            relation(&reporting, "monthly_sales").detail.as_deref()
        ],
        [Some("partitioned"), Some("materialized")]
    );
    assert_eq!(
        (
            relation(&reporting, "customer_revenue").kind,
            relation(&reporting, "customer_revenue").data_bytes
        ),
        (RelationKind::View, None)
    );
    assert!(
        customers
            .properties
            .contains(&Property::new("Owner", "dbrew")),
        "{:?}",
        customers.properties
    );
    assert!(public.support.cascade);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lets_the_owner_change_a_table_and_a_user_who_only_reads_nothing() {
    let owner = DB.driver(&DB.shop()).await;
    let reader = DB.driver(&DB.config("dbrew_readonly", "shop")).await;

    let as_owner = owner.schema_structure("public").await.unwrap();
    let as_reader = reader.schema_structure("public").await.unwrap();

    owner.close().await;
    reader.close().await;
    assert_eq!(
        [
            allowed(relation(&as_owner, "customers")),
            allowed(relation(&as_reader, "customers"))
        ],
        [(true, true, true), (false, false, false)]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_schema_that_does_not_exist() {
    let driver = DB.driver(&DB.shop()).await;

    let error = driver.schema_structure("missing").await.unwrap_err();

    driver.close().await;
    assert_eq!(error, DriverError::UnknownSchema("missing".to_owned()));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn describes_the_columns_of_a_table_with_defaults_and_comments() {
    let driver = DB.driver(&DB.shop()).await;

    let orders = driver.table_structure("public.orders").await.unwrap();
    let customers = driver.table_structure("public.customers").await.unwrap();

    driver.close().await;
    let found: Vec<_> = orders
        .columns
        .iter()
        .map(|column| {
            (
                column.name.as_str(),
                column.data_type.as_str(),
                column.nullable,
                column.default.as_deref(),
                column.extra.as_deref(),
                column.key,
            )
        })
        .collect();
    assert_eq!(
        found,
        [
            (
                "id",
                "bigint",
                false,
                None,
                Some("identity always"),
                Some(ColumnKey::Primary)
            ),
            (
                "public_id",
                "uuid",
                false,
                Some("gen_random_uuid()"),
                None,
                None
            ),
            (
                "customer_id",
                "bigint",
                false,
                None,
                None,
                Some(ColumnKey::Foreign)
            ),
            (
                "status",
                "order_status",
                false,
                Some("'pending'::order_status"),
                None,
                None
            ),
            (
                "placed_at",
                "timestamp with time zone",
                false,
                None,
                None,
                None
            ),
            ("note", "text", true, None, None, None),
        ]
    );
    let country = customers
        .columns
        .iter()
        .find(|column| column.name == "country")
        .unwrap();
    assert_eq!(
        country.comment.as_deref(),
        Some("ISO 3166-1 alpha-2 code, NULL when unknown.")
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn describes_the_indexes_and_foreign_keys_of_a_table() {
    let driver = DB.driver(&DB.shop()).await;

    let customers = driver.table_structure("public.customers").await.unwrap();
    let items = driver.table_structure("public.order_items").await.unwrap();

    driver.close().await;
    let indexes: Vec<_> = customers
        .indexes
        .iter()
        .map(|index| {
            (
                index.name.as_str(),
                index.columns.join(", "),
                index.unique,
                index.primary,
                index.method.as_deref(),
            )
        })
        .collect();
    assert_eq!(
        indexes,
        [
            ("customers_pkey", "id".to_owned(), true, true, Some("btree")),
            (
                "customers_email_key",
                "email".to_owned(),
                true,
                false,
                Some("btree")
            ),
            (
                "customers_email_lower_idx",
                "lower(email)".to_owned(),
                false,
                false,
                Some("btree")
            ),
        ]
    );
    let keys: Vec<_> = items
        .foreign_keys
        .iter()
        .map(|key| {
            (
                key.name.as_deref(),
                key.columns.join(", "),
                key.references.as_str(),
                key.referenced_columns.join(", "),
                key.on_delete.as_str(),
                key.on_update.as_str(),
            )
        })
        .collect();
    assert_eq!(
        keys,
        [
            (
                Some("order_items_order_id_fkey"),
                "order_id".to_owned(),
                "public.orders",
                "id".to_owned(),
                "CASCADE",
                "NO ACTION"
            ),
            (
                Some("order_items_product_id_fkey"),
                "product_id".to_owned(),
                "public.products",
                "id".to_owned(),
                "NO ACTION",
                "NO ACTION"
            ),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn writes_the_sql_of_a_change_without_running_it() {
    let driver = DB.driver(&DB.shop()).await;
    let ids = |ids: &[&str]| ids.iter().map(|&id| id.to_owned()).collect::<Vec<_>>();

    let drop = driver
        .structure_sql(&StructureChange::Drop {
            relations: ids(&[
                "public.customers",
                "reporting.monthly_sales",
                "public.\"Weird Names\"",
                "reporting.customer_revenue",
            ]),
            cascade: true,
        })
        .await;
    let truncate = driver
        .structure_sql(&StructureChange::Truncate {
            tables: ids(&["public.orders", "public.order_items"]),
            cascade: false,
            restart_identity: false,
        })
        .await;
    let columns = driver
        .structure_sql(&StructureChange::DropColumns {
            table: "public.orders".to_owned(),
            columns: ids(&["note", "placed_at"]),
            cascade: false,
        })
        .await;

    driver.close().await;
    assert_eq!(
        [drop, truncate, columns],
        [
            Ok(
                "DROP TABLE public.customers, public.\"Weird Names\" CASCADE;\n\
                DROP MATERIALIZED VIEW reporting.monthly_sales CASCADE;\n\
                DROP VIEW reporting.customer_revenue CASCADE;"
                    .to_owned()
            ),
            Ok("TRUNCATE TABLE public.orders, public.order_items;".to_owned()),
            Ok(
                "ALTER TABLE public.orders DROP COLUMN \"note\", DROP COLUMN \"placed_at\";"
                    .to_owned()
            ),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_a_change_to_something_that_is_not_one_relation() {
    let driver = DB.driver(&DB.shop()).await;
    let drop = |id: &str| StructureChange::Drop {
        relations: vec![id.to_owned()],
        cascade: false,
    };

    let missing = driver.structure_sql(&drop("public.missing")).await;
    let injected = driver
        .structure_sql(&drop("public.customers; DROP TABLE public.orders"))
        .await;
    let view = driver
        .structure_sql(&StructureChange::Truncate {
            tables: vec!["reporting.customer_revenue".to_owned()],
            cascade: false,
            restart_identity: false,
        })
        .await;

    driver.close().await;
    assert_eq!(
        missing,
        Err(DriverError::UnknownTable("public.missing".to_owned()))
    );
    assert!(injected.is_err(), "{injected:?}");
    assert_eq!(
        view,
        Err(DriverError::InvalidChange("only a table can be truncated"))
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn runs_the_sql_of_its_changes() {
    let driver = DB.driver(&DB.shop()).await;
    let table = "public.structure_scratch".to_owned();
    driver
        .run_query(
            "setup",
            "DROP TABLE IF EXISTS public.structure_scratch; \
             CREATE TABLE public.structure_scratch (id integer PRIMARY KEY, a text, b text); \
             INSERT INTO public.structure_scratch VALUES (1, 'a', 'b'), (2, 'c', 'd');",
        )
        .await
        .unwrap();
    let run = async |change: StructureChange| {
        let sql = driver.structure_sql(&change).await.unwrap();
        driver.run_query("change", &sql).await.unwrap()
    };

    run(StructureChange::DropColumns {
        table: table.clone(),
        columns: vec!["a".to_owned(), "b".to_owned()],
        cascade: false,
    })
    .await;
    let columns = driver.table_structure(&table).await.unwrap().columns;
    run(StructureChange::Truncate {
        tables: vec![table.clone()],
        cascade: false,
        restart_identity: false,
    })
    .await;
    let rows = driver
        .run_query("count", "SELECT count(*) FROM public.structure_scratch")
        .await
        .unwrap()
        .rows;
    run(StructureChange::Drop {
        relations: vec![table.clone()],
        cascade: false,
    })
    .await;
    let gone = driver.table_structure(&table).await;

    driver.close().await;
    let names: Vec<_> = columns.iter().map(|column| column.name.as_str()).collect();
    assert_eq!(names, ["id"]);
    assert_eq!(rows, [[Some("0".to_owned())]]);
    assert_eq!(gone, Err(DriverError::UnknownTable(table)));
}

fn input(name: &str, data_type: &str) -> ColumnInput {
    ColumnInput {
        name: name.to_owned(),
        data_type: data_type.to_owned(),
        nullable: true,
        default: None,
        auto_increment: false,
        comment: None,
    }
}

fn strings(values: &[&str]) -> Vec<String> {
    values.iter().map(|&value| value.to_owned()).collect()
}

/// Writes the SQL of a change, runs it and gives it back.
async fn change(driver: &SqlConnection, change: StructureChange) -> String {
    let sql = driver.structure_sql(&change).await.unwrap();
    driver
        .run_query("change", &sql)
        .await
        .unwrap_or_else(|error| panic!("{error}: {sql}"));
    sql
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn creates_a_table_and_changes_everything_about_it() {
    let driver = DB.driver(&DB.shop()).await;
    driver
        .run_query(
            "setup",
            "DROP TABLE IF EXISTS public.\"Build New\", public.\"Build Old\"",
        )
        .await
        .unwrap();
    let old = "public.\"Build Old\"".to_owned();
    let new = "public.\"Build New\"".to_owned();

    change(
        &driver,
        StructureChange::CreateTable {
            schema: "public".to_owned(),
            name: "Build Old".to_owned(),
            comment: Some("It's new".to_owned()),
            columns: vec![
                ColumnInput {
                    nullable: false,
                    auto_increment: true,
                    ..input("id", "bigint")
                },
                ColumnInput {
                    default: Some("'5'".to_owned()),
                    ..input("amount", "text")
                },
                input("customer", "bigint"),
            ],
            primary_key: strings(&["id"]),
        },
    )
    .await;
    change(
        &driver,
        StructureChange::EditTable {
            table: old,
            name: "Build New".to_owned(),
            comment: None,
        },
    )
    .await;
    driver
        .run_query(
            "rows",
            "INSERT INTO public.\"Build New\" (customer) VALUES (1)",
        )
        .await
        .unwrap();
    let retyped = change(
        &driver,
        StructureChange::EditColumn {
            table: new.clone(),
            column: "amount".to_owned(),
            to: ColumnInput {
                nullable: false,
                default: Some("7".to_owned()),
                comment: Some("In cents".to_owned()),
                ..input("Total", "integer")
            },
        },
    )
    .await;
    change(
        &driver,
        StructureChange::AddColumn {
            table: new.clone(),
            column: ColumnInput {
                nullable: false,
                default: Some("now()".to_owned()),
                comment: Some("Set once".to_owned()),
                ..input("made_at", "timestamptz")
            },
        },
    )
    .await;
    for (name, kind) in [
        ("build_plain", IndexKind::Index),
        ("build_unique", IndexKind::Unique),
    ] {
        change(
            &driver,
            StructureChange::AddIndex {
                table: new.clone(),
                index: IndexInput {
                    name: name.to_owned(),
                    kind,
                    columns: strings(&["Total", "made_at"]),
                },
            },
        )
        .await;
    }
    change(
        &driver,
        StructureChange::AddForeignKey {
            table: new.clone(),
            key: ForeignKeyInput {
                name: Some("build_customer".to_owned()),
                columns: strings(&["customer"]),
                references: "public.customers".to_owned(),
                referenced_columns: strings(&["id"]),
                on_update: ReferentialAction::Cascade,
                on_delete: ReferentialAction::SetNull,
            },
        },
    )
    .await;
    let built = driver.table_structure(&new).await.unwrap();
    change(
        &driver,
        StructureChange::DropForeignKey {
            table: new.clone(),
            name: "build_customer".to_owned(),
        },
    )
    .await;
    for index in ["build_plain", "build_unique", "Build Old_pkey"] {
        change(
            &driver,
            StructureChange::DropIndex {
                table: new.clone(),
                index: index.to_owned(),
                cascade: false,
            },
        )
        .await;
    }
    let stripped = driver.table_structure(&new).await.unwrap();
    change(
        &driver,
        StructureChange::AddIndex {
            table: new.clone(),
            index: IndexInput {
                name: String::new(),
                kind: IndexKind::Primary,
                columns: strings(&["id"]),
            },
        },
    )
    .await;
    let restarted = change(
        &driver,
        StructureChange::Truncate {
            tables: vec![new.clone()],
            cascade: false,
            restart_identity: true,
        },
    )
    .await;
    let ids = driver
        .run_query(
            "ids",
            "INSERT INTO public.\"Build New\" (customer) VALUES (1) RETURNING id, \"Total\"",
        )
        .await
        .unwrap();
    change(
        &driver,
        StructureChange::Drop {
            relations: vec![new],
            cascade: false,
        },
    )
    .await;
    driver.close().await;

    assert_eq!(
        retyped,
        "ALTER TABLE public.\"Build New\" ALTER COLUMN \"amount\" DROP DEFAULT, \
         ALTER COLUMN \"amount\" TYPE integer USING \"amount\"::integer, \
         ALTER COLUMN \"amount\" SET DEFAULT 7, ALTER COLUMN \"amount\" SET NOT NULL;\n\
         ALTER TABLE public.\"Build New\" RENAME COLUMN \"amount\" TO \"Total\";\n\
         COMMENT ON COLUMN public.\"Build New\".\"Total\" IS 'In cents';"
    );
    let columns: Vec<_> = built
        .columns
        .iter()
        .map(|column| {
            (
                column.name.as_str(),
                column.data_type.as_str(),
                column.nullable,
                column.default.as_deref(),
                column.comment.as_deref(),
            )
        })
        .collect();
    assert_eq!(
        columns,
        [
            ("id", "bigint", false, None, None),
            ("Total", "integer", false, Some("7"), Some("In cents")),
            ("customer", "bigint", true, None, None),
            (
                "made_at",
                "timestamp with time zone",
                false,
                Some("now()"),
                Some("Set once")
            ),
        ]
    );
    assert_eq!((built.indexes.len(), built.foreign_keys.len()), (3, 1));
    assert_eq!(
        (stripped.indexes.len(), stripped.foreign_keys.len()),
        (0, 0)
    );
    assert_eq!(
        restarted,
        "TRUNCATE TABLE public.\"Build New\" RESTART IDENTITY;"
    );
    assert_eq!(ids.rows, [[Some("1".to_owned()), Some("7".to_owned())]]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn does_not_cut_values_off_when_a_column_gets_shorter() {
    let driver = DB.driver(&DB.shop()).await;

    let sql = driver
        .structure_sql(&StructureChange::EditColumn {
            table: "public.tags".to_owned(),
            column: "name".to_owned(),
            to: ColumnInput {
                nullable: false,
                ..input("name", "varchar(3)")
            },
        })
        .await
        .unwrap();
    let error = driver.run_query("change", &sql).await.unwrap_err();

    driver.close().await;
    assert!(error.to_string().contains("value too long"), "{error}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn only_the_owner_of_the_schema_may_create_tables() {
    let owner = DB.driver(&DB.shop()).await;
    let reader = DB.driver(&DB.config("dbrew_readonly", "shop")).await;

    let allowed = [
        owner.schema_structure("public").await.unwrap().can_create,
        reader.schema_structure("public").await.unwrap().can_create,
    ];

    owner.close().await;
    reader.close().await;
    assert_eq!(allowed, [true, false]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_checks_of_a_table() {
    let driver = DB.driver(&DB.shop()).await;

    let table = driver
        .table_structure("public.defaults_and_constraints")
        .await
        .unwrap();

    driver.close().await;
    let found: Vec<_> = table
        .checks
        .iter()
        .map(|check| {
            (
                check.name.as_deref(),
                check.condition.as_str(),
                check.can_drop,
            )
        })
        .collect();
    assert_eq!(
        found,
        [
            (
                "defaults_and_constraints_code_check",
                "code ~ '^[A-Z]{3}$'::text"
            ),
            (
                "defaults_and_constraints_discount_check",
                "discount >= 0::numeric AND discount <= 100::numeric",
            ),
            (
                "defaults_and_constraints_quantity_check",
                "quantity >= 1 AND quantity <= 100",
            ),
        ]
        .map(|(name, condition)| (Some(name), condition, true))
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn counts_the_rows_of_a_table_a_filter_and_a_view() {
    let driver = DB.driver(&DB.shop()).await;

    let all = driver.count_rows("all", "public.page_views", "").await;
    let some = driver
        .count_rows("some", "public.page_views", "id <= 10")
        .await;
    let none = driver
        .count_rows("none", "reporting.customer_revenue", "1 = 0")
        .await;
    let injected = driver
        .count_rows("bad", "public.page_views", "1 = 1; DROP TABLE x")
        .await;

    driver.close().await;
    assert_eq!([all, some, none], [Ok(100_000.0), Ok(10.0), Ok(0.0)]);
    assert!(matches!(injected, Err(DriverError::InvalidFilter(_))));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn adds_a_check_that_holds_and_drops_it() {
    let driver = DB.driver(&DB.shop()).await;
    let table = "public.build_check".to_owned();
    driver
        .run_query(
            "setup",
            "DROP TABLE IF EXISTS build_check; CREATE TABLE build_check (amount int)",
        )
        .await
        .unwrap();

    change(
        &driver,
        StructureChange::AddCheck {
            table: table.clone(),
            name: Some("build_positive".to_owned()),
            condition: "amount > 0".to_owned(),
        },
    )
    .await;
    let refused = driver
        .run_query("insert", "INSERT INTO build_check VALUES (-1)")
        .await;
    let added = driver.table_structure(&table).await.unwrap().checks;
    change(
        &driver,
        StructureChange::DropCheck {
            table: table.clone(),
            name: "build_positive".to_owned(),
        },
    )
    .await;
    let dropped = driver.table_structure(&table).await.unwrap().checks;
    driver
        .run_query("teardown", "DROP TABLE build_check")
        .await
        .unwrap();
    driver.close().await;

    assert!(refused.is_err(), "{refused:?}");
    assert_eq!(
        added
            .iter()
            .map(|check| (check.name.as_deref(), check.can_drop))
            .collect::<Vec<_>>(),
        [(Some("build_positive"), true)]
    );
    assert!(dropped.is_empty(), "{dropped:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_functions_and_triggers_with_their_source() {
    let driver = DB.driver(&DB.shop()).await;

    let schema = driver.schema().await.unwrap();
    let objects = driver.schema_objects("public").await.unwrap();

    driver.close().await;
    let routines = objects.routines.unwrap();
    let function = routines
        .iter()
        .find(|routine| routine.name == "log_price_change")
        .unwrap();
    let tree = child(&child(&schema, "public").children, "Functions");
    assert_eq!(function.id, child(&tree.children, "log_price_change").id);
    assert_eq!(
        (
            function.kind,
            function.returns.as_deref(),
            function.language.as_str()
        ),
        (RoutineKind::Function, Some("trigger"), "plpgsql")
    );
    let trigger = objects
        .triggers
        .iter()
        .find(|trigger| trigger.name == "products_price_history")
        .unwrap();
    assert_eq!(
        (
            trigger.table.as_str(),
            trigger.timing.as_str(),
            trigger.events.join(", "),
            trigger.enabled
        ),
        ("public.products", "AFTER", "UPDATE".to_owned(), true)
    );
    assert!(
        trigger
            .source
            .starts_with("CREATE TRIGGER products_price_history")
    );
    let runs = trigger.function.as_ref().unwrap();
    assert_eq!(
        (Some(&runs.id), Some(&runs.source)),
        (Some(&function.id), function.source.as_ref())
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_values_of_an_enum_and_the_columns_that_use_it() {
    let driver = DB.driver(&DB.shop()).await;

    let objects = driver.schema_objects("public").await.unwrap();
    let orders = driver.table_structure("public.orders").await.unwrap();

    driver.close().await;
    let enums = objects.enums.unwrap();
    let status = enums
        .iter()
        .find(|entry| entry.name == "order_status")
        .unwrap();
    let values = strings(&["pending", "paid", "shipped", "cancelled"]);
    assert_eq!(status.values, values);
    assert_eq!(
        status.used_by,
        [ColumnUse {
            table: "public.orders".to_owned(),
            table_name: "orders".to_owned(),
            column: "status".to_owned()
        }]
    );
    let listed: Vec<_> = orders
        .columns
        .into_iter()
        .filter_map(|column| Some((column.name, column.values?)))
        .collect();
    assert_eq!(listed, [("status".to_owned(), values)]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn creates_a_database_with_an_encoding_and_a_collation() {
    let driver = DB.driver(&DB.shop()).await;
    let options = driver.database_options().await.unwrap();
    for name in ["Create Plain", "Create Latin"] {
        driver
            .run_query("setup", &format!("DROP DATABASE IF EXISTS \"{name}\""))
            .await
            .unwrap();
    }

    change(
        &driver,
        StructureChange::CreateDatabase {
            name: "Create Plain".to_owned(),
            encoding: None,
            collation: None,
        },
    )
    .await;
    change(
        &driver,
        StructureChange::CreateDatabase {
            name: "Create Latin".to_owned(),
            encoding: Some("LATIN1".to_owned()),
            collation: Some("C".to_owned()),
        },
    )
    .await;

    let created = driver
        .run_query(
            "read",
            "SELECT datname, pg_encoding_to_char(encoding), datcollate, datctype \
             FROM pg_database WHERE datname LIKE 'Create %' ORDER BY datname",
        )
        .await
        .unwrap();
    let there = DB.schema(&DB.config("dbrew", "Create Latin")).await;
    for name in ["Create Plain", "Create Latin"] {
        driver
            .run_query("cleanup", &format!("DROP DATABASE \"{name}\" WITH (FORCE)"))
            .await
            .unwrap();
    }
    driver.close().await;

    let created: Vec<Vec<_>> = created
        .rows
        .iter()
        .map(|row| row.iter().map(|value| value.as_deref().unwrap()).collect())
        .collect();
    assert_eq!(
        created,
        [
            ["Create Latin", "LATIN1", "C", "C"],
            ["Create Plain", "UTF8", "en_US.utf8", "en_US.utf8"],
        ]
    );
    assert_eq!(common::labels(&there), ["public"]);
    assert_eq!(
        (
            options.default_encoding.as_str(),
            options.default_collation.as_str(),
            options.shows_every_database
        ),
        ("UTF8", "en_US.utf8", false)
    );
    let collations = |encoding: &str| {
        let found = options
            .encodings
            .iter()
            .find(|entry| entry.name == encoding);
        found.map(|entry| entry.collations.clone())
    };
    assert_eq!(collations("LATIN1"), Some(strings(&["C", "POSIX"])));
    assert_eq!(
        collations("UTF8"),
        Some(strings(&["C", "C.utf8", "POSIX", "en_US.utf8"]))
    );
    assert_eq!(collations("GBK"), None);
}
