//! Runs against the seeded SQLite file from `pnpm db:up`: `pnpm test:db`. Tests that write work
//! on a copy of it.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use dbrew_core::{
    ColumnInput, ColumnKey, ConnectionConfig, ConnectionSecrets, DataKind, Endpoint, Engine,
    FileEndpoint, ForeignKeyInput, IndexInput, IndexKind, Property, QueryResult, ReadOnlyReason,
    ReferentialAction, RelationKind, RelationSummary, RowChange, SchemaNode, SchemaNodeKind,
    SchemaStructure, StructureChange, TablePage, TableQuery, TableSort,
};
use dbrew_drivers::{DriverError, connect, test};
use tempfile::TempDir;

mod common;

use common::{
    NASTY, SqlConnection, cells, child, labels, names, offered, rows, run_shown_changes,
    save_offered_values, shown_rows, texts,
};

const SEED: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../docker/data/shop.sqlite");

fn config(path: &Path) -> ConnectionConfig {
    ConnectionConfig {
        endpoint: Endpoint::File(FileEndpoint {
            path: path.to_string_lossy().into_owned(),
        }),
        auth_method: None,
        values: BTreeMap::new(),
        saved_secrets: BTreeSet::new(),
    }
}

async fn open(path: &Path) -> SqlConnection {
    let driver = connect(
        Engine::Sqlite,
        &config(path),
        &ConnectionSecrets::default(),
        None,
    )
    .await
    .unwrap();
    SqlConnection(driver)
}

/// The seeded file, which the test only reads.
async fn shop() -> SqlConnection {
    open(Path::new(SEED)).await
}

/// A copy of the seeded file for a test that writes, removed with the folder.
async fn copy() -> (TempDir, SqlConnection) {
    let folder = TempDir::new().unwrap();
    let path = folder.path().join("shop.sqlite");
    std::fs::copy(SEED, &path).unwrap();
    let driver = open(&path).await;
    (folder, driver)
}

async fn test_error(path: &Path) -> DriverError {
    test(
        Engine::Sqlite,
        &config(path),
        &ConnectionSecrets::default(),
        None,
    )
    .await
    .unwrap_err()
}

async fn schema() -> Vec<SchemaNode> {
    let driver = shop().await;
    let schema = driver.schema().await.unwrap();
    driver.close().await;
    schema
}

async fn page(table: &str, query: &TableQuery) -> Result<TablePage, DriverError> {
    let driver = shop().await;
    let page = driver.table_page(table, query).await;
    driver.close().await;
    page
}

async fn run(sql: &str) -> Result<QueryResult, DriverError> {
    let driver = shop().await;
    let result = driver.run_query("run", sql).await;
    driver.close().await;
    result
}

async fn read_only(sql: &str) -> Result<QueryResult, DriverError> {
    let driver = shop().await;
    let result = driver.run_read_only("run", sql).await;
    driver.close().await;
    result
}

fn value<'a>(page: &'a TablePage, name: &str) -> Option<&'a str> {
    let index = page
        .columns
        .iter()
        .position(|column| column.name == name)
        .unwrap();
    page.rows[0].values[index].as_deref()
}

fn label(name: &str) -> TableQuery {
    TableQuery {
        filter: format!("label = '{name}'"),
        ..rows(1)
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_the_sqlite_version_when_the_test_succeeds() {
    let result = test(
        Engine::Sqlite,
        &config(Path::new(SEED)),
        &ConnectionSecrets::default(),
        None,
    )
    .await
    .unwrap();

    assert!(result.server.starts_with("SQLite 3."), "{result:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_file_that_does_not_exist_without_creating_it() {
    let folder = TempDir::new().unwrap();
    let path = folder.path().join("typo.sqlite");

    let error = test_error(&path).await;

    assert_eq!(
        (error, path.exists()),
        (
            DriverError::MissingFile(path.to_string_lossy().into_owned()),
            false
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_file_that_is_not_a_database() {
    let error = test_error(Path::new(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/Cargo.toml"
    )))
    .await;

    assert_eq!(error.to_string(), "file is not a database");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_tables_and_views_without_sqlite_own_and_shadow_tables() {
    let schema = schema().await;

    let main = child(&schema, "main");
    assert_eq!(
        labels(&main.children),
        [
            "Weird Names",
            "all_types",
            "audit_log",
            "categories",
            "customers",
            "defaults_and_constraints",
            "empty_table",
            "order",
            "order_items",
            "orders",
            "page_views",
            "price_history",
            "product_tags",
            "products",
            "products_search",
            "single_column",
            "strict_types",
            "tags",
            "wide_table",
            "Views"
        ]
    );
    assert_eq!(
        labels(&child(&main.children, "Views").children),
        ["customer_revenue", "monthly_sales"]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_columns_with_their_type_and_keys() {
    let schema = schema().await;

    let main = &child(&schema, "main").children;
    let orders = child(main, "orders");
    let id = child(&orders.children, "id");
    let customer = child(&orders.children, "customer_id");
    let status = child(&orders.children, "status");
    let untyped = child(&child(main, "all_types").children, "c_untyped");
    assert_eq!(
        (
            id.kind,
            customer.kind,
            customer.id.as_str(),
            status.detail.as_deref(),
            untyped.detail.as_deref()
        ),
        (
            SchemaNodeKind::Column {
                data: DataKind::Number,
                key: Some(ColumnKey::Primary)
            },
            SchemaNodeKind::Column {
                data: DataKind::Number,
                key: Some(ColumnKey::Foreign)
            },
            "\"main\".\"orders\".\"customer_id\"",
            Some("TEXT"),
            None
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn leaves_out_the_hidden_columns_of_a_virtual_table() {
    let schema = schema().await;

    let search = child(&child(&schema, "main").children, "products_search");
    assert_eq!(labels(&search.children), ["sku", "name"]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn quotes_awkward_names_in_node_ids() {
    let schema = schema().await;

    let main = &child(&schema, "main").children;
    let weird = child(main, "Weird Names");
    assert_eq!(
        (
            weird.id.as_str(),
            child(&weird.children, "quote\"inside").id.as_str(),
            child(main, "order").id.as_str()
        ),
        (
            "\"main\".\"Weird Names\"",
            "\"main\".\"Weird Names\".\"quote\"\"inside\"",
            "\"main\".\"order\""
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_foreign_keys_with_the_table_they_point_to() {
    let driver = shop().await;

    let keys = driver.foreign_keys().await.unwrap();

    driver.close().await;
    let found: Vec<_> = [
        "\"main\".\"products\"",
        "\"main\".\"orders\"",
        "\"main\".\"categories\"",
    ]
    .into_iter()
    .map(|table| {
        let key = keys.iter().find(|key| key.table == table).unwrap();
        (
            key.columns.join(","),
            key.references.as_str(),
            key.referenced_columns.join(","),
            key.unique,
            key.nullable,
        )
    })
    .collect();
    assert_eq!(
        found,
        [
            (
                "category_id".to_owned(),
                "\"main\".\"categories\"",
                "id".to_owned(),
                false,
                true
            ),
            (
                "customer_id".to_owned(),
                "\"main\".\"customers\"",
                "id".to_owned(),
                false,
                false
            ),
            (
                "parent_id".to_owned(),
                "\"main\".\"categories\"",
                "id".to_owned(),
                false,
                true
            ),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn tells_which_columns_take_null_are_unique_or_indexed() {
    let driver = shop().await;

    let tables = driver.table_details().await.unwrap();

    driver.close().await;
    let column = |table: &str, name: &str| {
        let column = tables
            .iter()
            .find(|found| found.table == format!("\"main\".\"{table}\""))
            .unwrap()
            .columns
            .iter()
            .find(|column| column.name == name)
            .unwrap();
        (column.nullable, column.unique, column.indexed)
    };
    assert_eq!(
        [
            column("customers", "id"),
            column("customers", "email"),
            column("customers", "country"),
            column("orders", "customer_id"),
            column("orders", "placed_at"),
            column("order_items", "order_id"),
            column("defaults_and_constraints", "code"),
        ],
        [
            (false, true, true),
            (false, true, true),
            (true, false, false),
            (false, false, true),
            (false, false, false),
            (false, false, true),
            (false, false, true),
        ]
    );
    assert!(tables.iter().all(|table| !table.table.contains("revenue")));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn loads_the_first_rows_of_a_table_in_key_order() {
    let page = page("\"main\".\"page_views\"", &rows(3)).await.unwrap();

    let keys: Vec<_> = page.rows.iter().map(|row| row.key.join(",")).collect();
    assert_eq!(
        (keys, page.has_more, page.read_only),
        (
            vec!["1".to_owned(), "2".to_owned(), "3".to_owned()],
            true,
            None
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn describes_the_columns_of_a_table() {
    let page = page("\"main\".\"customers\"", &rows(1)).await.unwrap();

    let id = &page.columns[0];
    let opt_in = &page.columns[4];
    let created = &page.columns[5];
    assert_eq!(
        (
            id.primary_key,
            id.has_default,
            id.nullable,
            opt_in.has_default,
            created.kind,
            created.data_type.as_str()
        ),
        (true, true, false, true, DataKind::Text, "TEXT")
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn treats_generated_columns_as_read_only_and_marks_foreign_keys() {
    let types = page("\"main\".\"all_types\"", &rows(1)).await.unwrap();
    let orders = page("\"main\".\"orders\"", &rows(1)).await.unwrap();

    let names = |page: &TablePage, pick: fn(&dbrew_core::TableColumn) -> bool| {
        page.columns
            .iter()
            .filter(|column| pick(column))
            .map(|column| column.name.clone())
            .collect::<Vec<_>>()
    };
    assert_eq!(
        (
            names(&types, |column| column.generated),
            names(&orders, |column| column.foreign_key)
        ),
        (
            vec![
                "c_generated_virtual".to_owned(),
                "c_generated_stored".to_owned()
            ],
            vec!["customer_id".to_owned()]
        )
    );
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

    let page = page("\"main\".\"customers\"", &query).await.unwrap();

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
    let page = page("\"main\".\"Weird Names\"", &rows(5)).await;

    assert!(page.is_ok(), "{page:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_filter_sqlite_does_not_understand() {
    let query = TableQuery {
        filter: "no_such_column = 1".to_owned(),
        ..rows(5)
    };

    let error = page("\"main\".\"customers\"", &query).await.unwrap_err();

    assert_eq!(error.to_string(), "no such column: no_such_column");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_a_filter_with_a_second_statement() {
    let query = TableQuery {
        filter: "id = 1; DELETE FROM customers".to_owned(),
        ..rows(5)
    };

    let error = page("\"main\".\"customers\"", &query).await.unwrap_err();

    assert!(matches!(error, DriverError::InvalidFilter(_)), "{error:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_table_that_does_not_exist() {
    let missing = [
        "\"main\".\"missing\"",
        "\"main\".\"sqlite_sequence\"",
        "\"main\".\"products_search_data\"",
        "\"temp\".\"customers\"",
        "main.customers",
    ];

    for table in missing {
        let error = page(table, &rows(5)).await.unwrap_err();

        assert_eq!(error, DriverError::UnknownTable(table.to_owned()));
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_why_rows_cannot_be_edited() {
    let reasons = [
        page("\"main\".\"customer_revenue\"", &rows(1)).await,
        page("\"main\".\"audit_log\"", &rows(1)).await,
        page("\"main\".\"products_search\"", &rows(1)).await,
    ]
    .map(|page| page.unwrap().read_only);

    assert_eq!(
        reasons,
        [
            Some(ReadOnlyReason::View),
            Some(ReadOnlyReason::NoPrimaryKey),
            Some(ReadOnlyReason::NoPrimaryKey)
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_a_value_of_every_storage_class_as_text() {
    let typical = page("\"main\".\"all_types\"", &label("typical"))
        .await
        .unwrap();
    let precise = page("\"main\".\"all_types\"", &label("js-precision"))
        .await
        .unwrap();
    let mixed = page("\"main\".\"all_types\"", &label("mixed-affinity"))
        .await
        .unwrap();

    assert_eq!(
        [
            value(&typical, "c_blob"),
            value(&typical, "c_double"),
            value(&typical, "c_bigint"),
            value(&precise, "c_double"),
            value(&precise, "c_bigint"),
            value(&mixed, "c_integer"),
            value(&mixed, "c_double"),
            value(&mixed, "c_untyped"),
        ],
        [
            Some("0xDEADBEEF"),
            Some("2.718281828459045"),
            Some("9876543210"),
            Some("0.30000000000000004"),
            Some("9007199254740993"),
            Some("not a number"),
            Some("0x00FF"),
            Some("0xCAFE"),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn inserts_updates_and_deletes_a_row() {
    let (_folder, driver) = copy().await;
    let table = "\"main\".\"customers\"";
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
    driver
        .apply_changes(table, std::slice::from_ref(&update))
        .await
        .unwrap();
    let unchanged = driver.apply_changes(table, &[update]).await;
    let updated = driver.table_page(table, &mine(email)).await.unwrap();
    let delete = RowChange::Delete { key };
    driver.apply_changes(table, &[delete]).await.unwrap();
    let deleted = driver.table_page(table, &mine(email)).await.unwrap();
    driver.close().await;

    assert_eq!(
        (
            cells(&inserted),
            unchanged,
            cells(&updated),
            deleted.rows.len()
        ),
        (
            vec![vec![Some("O'Brien"), None]],
            Ok(()),
            vec![vec![Some("Updated"), Some("HU")]],
            0
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn edits_a_row_by_a_composite_key() {
    let (_folder, driver) = copy().await;
    let table = "\"main\".\"order_items\"";
    let first = driver.table_page(table, &rows(1)).await.unwrap();

    let update = RowChange::Update {
        key: first.rows[0].key.clone(),
        values: texts(&[("quantity", Some("7"))]),
    };
    let saved = driver.apply_changes(table, &[update]).await;
    let after = driver.table_page(table, &rows(1)).await.unwrap();
    driver.close().await;

    assert_eq!((saved, value(&after, "quantity")), (Ok(()), Some("7")));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn shows_row_changes_as_sql_that_does_the_same() {
    let (_folder, driver) = copy().await;
    driver
        .run_query(
            "create",
            "DROP TABLE IF EXISTS preview_scratch; \
             CREATE TABLE preview_scratch (id INTEGER PRIMARY KEY, note TEXT, data BLOB)",
        )
        .await
        .unwrap();

    let left = run_shown_changes(&driver, "\"main\".\"preview_scratch\"", NASTY, "0xCAFE").await;
    driver.close().await;

    assert_eq!(left, shown_rows("0xCAFE"));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn offers_the_values_an_enum_and_a_boolean_take() {
    let (_folder, driver) = copy().await;
    driver
        .run_query(
            "create",
            "DROP TABLE IF EXISTS values_scratch; \
             CREATE TABLE values_scratch (id INTEGER PRIMARY KEY, flag BOOLEAN, note TEXT)",
        )
        .await
        .unwrap();

    let saved = save_offered_values(&driver, "\"main\".\"values_scratch\"").await;
    driver.close().await;

    assert_eq!(saved, [offered("flag", &["1", "0"])]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn saves_nothing_when_one_change_fails() {
    let (_folder, driver) = copy().await;
    let table = "\"main\".\"customers\"";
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
async fn reports_a_value_the_table_does_not_take() {
    let (_folder, driver) = copy().await;
    let changes = [
        ("\"main\".\"customers\"", texts(&[("country", Some("HUN"))])),
        (
            "\"main\".\"orders\"",
            texts(&[("customer_id", Some("999999"))]),
        ),
        (
            "\"main\".\"strict_types\"",
            texts(&[("c_int", Some("many"))]),
        ),
    ];

    let mut errors = Vec::new();
    for (table, values) in changes {
        let change = RowChange::Update {
            key: vec!["1".to_owned()],
            values,
        };
        let error = driver.apply_changes(table, &[change]).await.unwrap_err();
        errors.push(error.to_string());
    }
    driver.close().await;

    assert_eq!(
        errors,
        [
            "CHECK constraint failed: length(country) = 2",
            "FOREIGN KEY constraint failed",
            "cannot store TEXT value in INT column strict_types.c_int",
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn writes_back_every_value_it_reads() {
    let (_folder, driver) = copy().await;
    let table = "\"main\".\"all_types\"";

    let mut saved = Vec::new();
    for name in ["typical", "minimum", "maximum", "unicode", "js-precision"] {
        let before = driver.table_page(table, &label(name)).await.unwrap();
        let writable = before
            .columns
            .iter()
            .zip(&before.rows[0].values)
            .filter(|(column, _)| !column.generated && !column.primary_key)
            .map(|(column, value)| (column.name.clone(), value.clone()))
            .collect();
        let update = RowChange::Update {
            key: before.rows[0].key.clone(),
            values: writable,
        };
        let result = driver.apply_changes(table, &[update]).await;
        let after = driver.table_page(table, &label(name)).await.unwrap();
        saved.push((name, result, cells(&after) == cells(&before)));
    }
    driver.close().await;

    assert!(
        saved
            .iter()
            .all(|(_, result, same)| result.is_ok() && *same),
        "{saved:?}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn runs_a_query_and_returns_its_rows_as_text() {
    let result = run(
        "SELECT 1 AS one, NULL AS empty, 'a' || 'b' AS joined, x'CAFE' AS bytes, \
         0.1 + 0.2 AS sum",
    )
    .await
    .unwrap();

    assert_eq!(
        (names(&result), &result.rows),
        (
            vec!["one", "empty", "joined", "bytes", "sum"],
            &vec![vec![
                Some("1".to_owned()),
                None,
                Some("ab".to_owned()),
                Some("0xCAFE".to_owned()),
                Some("0.30000000000000004".to_owned())
            ]]
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn names_the_type_of_every_query_column() {
    let result = run("SELECT id, label, c_boolean, c_blob, 1.5 AS expression \
         FROM all_types WHERE label = 'typical'")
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
            ("integer", DataKind::Number),
            ("text", DataKind::Text),
            ("boolean", DataKind::Bool),
            ("blob", DataKind::Other),
            ("real", DataKind::Number),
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
async fn counts_the_rows_a_statement_changed() {
    let result = run("CREATE TEMPORARY TABLE scratch (n int); \
         INSERT INTO scratch VALUES (1), (2), (3); \
         DELETE FROM scratch WHERE n > 1")
    .await
    .unwrap();

    assert_eq!((result.columns.len(), result.rows_affected), (0, 5));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn returns_the_rows_of_the_last_statement_that_has_some() {
    let result = run("SELECT 1 AS first; SELECT 2 AS second; PRAGMA foreign_keys = OFF")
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
    let result = run("SELECT id FROM page_views LIMIT 10001").await.unwrap();

    assert_eq!(
        (result.rows.len(), result.truncated),
        (QueryResult::MAX_ROWS, true)
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_sql_sqlite_refuses() {
    let error = run("SELECT * FROM nowhere").await.unwrap_err();

    assert_eq!(error.to_string(), "no such table: nowhere");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_sql_that_leaves_a_transaction_open() {
    let (_folder, driver) = copy().await;
    let count = "SELECT count(*) FROM tags";
    let before = driver.run_query("run", count).await.unwrap();

    let error = driver
        .run_query("run", "BEGIN; INSERT INTO tags (name) VALUES ('left open')")
        .await
        .unwrap_err();

    let after = driver.run_query("run", count).await.unwrap();
    driver.close().await;
    assert_eq!(
        (error, after.rows),
        (DriverError::OpenTransaction, before.rows)
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn stops_a_running_query() {
    let driver = shop().await;
    let running = tokio::spawn({
        let driver = driver.clone();
        async move {
            driver
                .run_query(
                    "slow",
                    "WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n) \
                     SELECT count(*) FROM n",
                )
                .await
        }
    });
    tokio::time::sleep(std::time::Duration::from_millis(500)).await;

    driver.stop_query("slow").await.unwrap();

    let result = tokio::time::timeout(std::time::Duration::from_secs(5), running)
        .await
        .unwrap()
        .unwrap();
    driver.close().await;
    assert_eq!(result.unwrap_err().to_string(), "interrupted");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn keeps_a_setting_of_one_run_out_of_the_next() {
    let driver = shop().await;
    driver
        .run_query("run", "PRAGMA foreign_keys = OFF")
        .await
        .unwrap();

    let mut settings = Vec::new();
    for _ in 0..5 {
        let result = driver
            .run_query("run", "PRAGMA foreign_keys")
            .await
            .unwrap();
        settings.extend(result.rows.into_iter().flatten().flatten());
    }
    driver.close().await;

    assert!(settings.iter().all(|on| on == "1"), "{settings:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_returns_rows_as_text() {
    let result = read_only("SELECT 1 AS one, NULL AS empty;").await.unwrap();

    assert_eq!(
        (names(&result), &result.rows),
        (
            vec!["one", "empty"],
            &vec![vec![Some("1".to_owned()), None]]
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_refuses_every_kind_of_write() {
    let folder = TempDir::new().unwrap();
    let elsewhere = folder.path().join("copy.sqlite");
    let attached = folder.path().join("attached.sqlite");
    let writes = [
        "DELETE FROM categories".to_owned(),
        "UPDATE categories SET name = name".to_owned(),
        "INSERT INTO tags (name) VALUES ('nope')".to_owned(),
        "CREATE TABLE nope (n int)".to_owned(),
        "PRAGMA user_version = 7".to_owned(),
        format!("VACUUM INTO '{}'", elsewhere.display()),
        format!("ATTACH '{}' AS other", attached.display()),
    ];

    for sql in &writes {
        let error = read_only(sql).await.unwrap_err().to_string();

        assert!(
            error.contains("readonly database") || error.contains("unable to open database"),
            "{sql}: {error}"
        );
    }
    assert!(
        std::fs::metadata(&elsewhere).map_or(true, |file| file.len() == 0),
        "VACUUM INTO wrote a copy"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_takes_one_statement() {
    let escapes = [
        "COMMIT; DELETE FROM categories",
        "PRAGMA query_only = OFF; DELETE FROM categories",
        "SELECT 1; DELETE FROM categories",
    ];

    for sql in escapes {
        let error = read_only(sql).await.unwrap_err();

        assert_eq!(error, DriverError::SeveralStatements, "{sql}");
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_leaves_nothing_behind_for_the_next_run() {
    let driver = shop().await;
    driver
        .run_read_only("run", "PRAGMA query_only = OFF")
        .await
        .unwrap();

    let error = driver
        .run_read_only("run", "DELETE FROM categories")
        .await
        .unwrap_err()
        .to_string();

    driver.close().await;
    assert!(error.contains("readonly database"), "{error}");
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
async fn lists_the_relations_of_the_file_and_what_can_change() {
    let driver = shop().await;

    let main = driver.schema_structure("\"main\"").await.unwrap();

    driver.close().await;
    let found: Vec<_> = ["customers", "customer_revenue", "products_search"]
        .into_iter()
        .map(|name| {
            let relation = relation(&main, name);
            (
                relation.id.as_str(),
                relation.kind,
                relation.detail.as_deref(),
                allowed(relation),
            )
        })
        .collect();
    assert_eq!(
        found,
        [
            (
                "\"main\".\"customers\"",
                RelationKind::Table,
                None,
                (true, true, true)
            ),
            (
                "\"main\".\"customer_revenue\"",
                RelationKind::View,
                None,
                (true, false, false)
            ),
            (
                "\"main\".\"products_search\"",
                RelationKind::Table,
                Some("virtual"),
                (true, true, false)
            ),
        ]
    );
    assert_eq!(
        [
            relation(&main, "strict_types").properties.as_slice(),
            relation(&main, "product_tags").properties.as_slice()
        ],
        [
            [Property::new("Strict", "Yes")].as_slice(),
            [Property::new("Without Rowid", "Yes")].as_slice()
        ]
    );
    assert!(
        main.relations
            .iter()
            .all(|relation| !relation.name.starts_with("products_search_")),
        "shadow tables are listed"
    );
    assert_eq!(
        (relation(&main, "customers").rows, main.support.cascade),
        (None, false)
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn allows_no_change_in_a_file_that_cannot_be_written() {
    let folder = TempDir::new().unwrap();
    let path = folder.path().join("shop.sqlite");
    std::fs::copy(SEED, &path).unwrap();
    let mut permissions = std::fs::metadata(&path).unwrap().permissions();
    permissions.set_readonly(true);
    std::fs::set_permissions(&path, permissions).unwrap();
    let driver = open(&path).await;

    let main = driver.schema_structure("\"main\"").await.unwrap();

    driver.close().await;
    assert_eq!(allowed(relation(&main, "customers")), (false, false, false));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_schema_that_is_not_the_file() {
    let driver = shop().await;

    let error = driver.schema_structure("\"temp\"").await.unwrap_err();

    driver.close().await;
    assert_eq!(error, DriverError::UnknownSchema("\"temp\"".to_owned()));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn describes_the_columns_indexes_and_foreign_keys_of_a_table() {
    let driver = shop().await;

    let orders = driver.table_structure("\"main\".\"orders\"").await.unwrap();
    let items = driver
        .table_structure("\"main\".\"order_items\"")
        .await
        .unwrap();

    driver.close().await;
    let columns: Vec<_> = orders
        .columns
        .iter()
        .map(|column| {
            (
                column.name.as_str(),
                column.data_type.as_str(),
                column.nullable,
                column.default.as_deref(),
                column.key,
            )
        })
        .collect();
    assert_eq!(
        columns,
        [
            ("id", "INTEGER", false, None, Some(ColumnKey::Primary)),
            ("public_id", "TEXT", false, None, None),
            (
                "customer_id",
                "INTEGER",
                false,
                None,
                Some(ColumnKey::Foreign)
            ),
            ("status", "TEXT", false, Some("'pending'"), None),
            ("placed_at", "TEXT", false, None, None),
            ("note", "TEXT", true, None, None),
        ]
    );
    let indexes: Vec<_> = orders
        .indexes
        .iter()
        .map(|index| (index.name.as_str(), index.columns.join(", "), index.unique))
        .collect();
    assert_eq!(
        indexes,
        [
            ("orders_customer_id_idx", "customer_id".to_owned(), false),
            ("orders_pending_idx", "placed_at".to_owned(), false),
            ("sqlite_autoindex_orders_1", "public_id".to_owned(), true),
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
            )
        })
        .collect();
    assert_eq!(
        keys,
        [
            (
                None,
                "product_id".to_owned(),
                "\"main\".\"products\"",
                "id".to_owned(),
                "NO ACTION"
            ),
            (
                None,
                "order_id".to_owned(),
                "\"main\".\"orders\"",
                "id".to_owned(),
                "CASCADE"
            ),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn writes_the_sql_of_a_change_without_running_it() {
    let driver = shop().await;
    let ids = |ids: &[&str]| ids.iter().map(|&id| id.to_owned()).collect::<Vec<_>>();

    let drop = driver
        .structure_sql(&StructureChange::Drop {
            relations: ids(&["\"main\".\"customers\"", "\"main\".\"customer_revenue\""]),
            cascade: false,
        })
        .await;
    let truncate = driver
        .structure_sql(&StructureChange::Truncate {
            tables: ids(&["\"main\".\"orders\"", "\"main\".\"Weird Names\""]),
            cascade: false,
            restart_identity: false,
        })
        .await;
    let columns = driver
        .structure_sql(&StructureChange::DropColumns {
            table: "\"main\".\"orders\"".to_owned(),
            columns: ids(&["note", "placed_at"]),
            cascade: false,
        })
        .await;

    driver.close().await;
    assert_eq!(
        [drop, truncate, columns],
        [
            Ok(
                "DROP TABLE \"main\".\"customers\";\nDROP VIEW \"main\".\"customer_revenue\";"
                    .to_owned()
            ),
            Ok(
                "DELETE FROM \"main\".\"orders\";\nDELETE FROM \"main\".\"Weird Names\";"
                    .to_owned()
            ),
            Ok("ALTER TABLE \"main\".\"orders\" DROP COLUMN \"note\";\n\
                ALTER TABLE \"main\".\"orders\" DROP COLUMN \"placed_at\";"
                .to_owned()),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_a_change_to_something_that_is_not_one_relation() {
    let driver = shop().await;
    let drop = |id: &str| StructureChange::Drop {
        relations: vec![id.to_owned()],
        cascade: false,
    };
    let injected_id = "\"main\".\"customers\"; DROP TABLE orders";

    let missing = driver.structure_sql(&drop("\"main\".\"missing\"")).await;
    let injected = driver.structure_sql(&drop(injected_id)).await;
    let own = driver
        .structure_sql(&drop("\"main\".\"sqlite_sequence\""))
        .await;

    driver.close().await;
    assert_eq!(
        [missing, injected, own],
        [
            Err(DriverError::UnknownTable("\"main\".\"missing\"".to_owned())),
            Err(DriverError::UnknownTable(injected_id.to_owned())),
            Err(DriverError::UnknownTable(
                "\"main\".\"sqlite_sequence\"".to_owned()
            )),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn runs_the_sql_of_its_changes() {
    let (_folder, driver) = copy().await;
    let table = "\"main\".\"audit_log\"".to_owned();
    let run = async |change: StructureChange| {
        let sql = driver.structure_sql(&change).await.unwrap();
        driver.run_query("change", &sql).await.unwrap()
    };
    let before = driver.table_structure(&table).await.unwrap().columns.len();
    let last = driver.table_structure(&table).await.unwrap().columns[before - 1]
        .name
        .clone();

    run(StructureChange::DropColumns {
        table: table.clone(),
        columns: vec![last],
        cascade: false,
    })
    .await;
    let after = driver.table_structure(&table).await.unwrap().columns.len();
    run(StructureChange::Truncate {
        tables: vec![table.clone()],
        cascade: false,
        restart_identity: false,
    })
    .await;
    let rows = driver
        .run_query("count", "SELECT count(*) FROM audit_log")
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
    assert_eq!(
        (before - after, rows),
        (1, vec![vec![Some("0".to_owned())]])
    );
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
async fn creates_a_table_and_changes_what_sqlite_can_change() {
    let (_folder, driver) = copy().await;
    let old = "\"main\".\"Build Old\"".to_owned();
    let new = "\"main\".\"Build New\"".to_owned();

    change(
        &driver,
        StructureChange::CreateTable {
            schema: "\"main\"".to_owned(),
            name: "Build Old".to_owned(),
            comment: None,
            columns: vec![
                ColumnInput {
                    nullable: false,
                    ..input("id", "INTEGER")
                },
                input("amount", "TEXT"),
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
    change(
        &driver,
        StructureChange::EditColumn {
            table: new.clone(),
            column: "amount".to_owned(),
            to: input("Total", "TEXT"),
        },
    )
    .await;
    change(
        &driver,
        StructureChange::AddColumn {
            table: new.clone(),
            column: ColumnInput {
                nullable: false,
                default: Some("0".to_owned()),
                ..input("paid", "INTEGER")
            },
        },
    )
    .await;
    change(
        &driver,
        StructureChange::AddIndex {
            table: new.clone(),
            index: IndexInput {
                name: "build_unique".to_owned(),
                kind: IndexKind::Unique,
                columns: strings(&["Total", "paid"]),
            },
        },
    )
    .await;
    let numbered = driver
        .run_query(
            "ids",
            "INSERT INTO \"Build New\" (Total) VALUES ('a') RETURNING id, paid",
        )
        .await
        .unwrap();
    let built = driver.table_structure(&new).await.unwrap();
    change(
        &driver,
        StructureChange::DropIndex {
            table: new.clone(),
            index: "build_unique".to_owned(),
            cascade: false,
        },
    )
    .await;
    let stripped = driver.table_structure(&new).await.unwrap();
    driver.close().await;

    let columns: Vec<_> = built
        .columns
        .iter()
        .map(|column| (column.name.as_str(), column.default.as_deref()))
        .collect();
    assert_eq!(
        columns,
        [("id", None), ("Total", None), ("paid", Some("0"))]
    );
    assert_eq!(
        numbered.rows,
        [[Some("1".to_owned()), Some("0".to_owned())]]
    );
    assert_eq!((built.indexes.len(), stripped.indexes.len()), (1, 0));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_what_sqlite_cannot_change_on_an_existing_table() {
    let driver = shop().await;
    let table = "\"main\".\"orders\"".to_owned();
    let changes = [
        StructureChange::EditColumn {
            table: table.clone(),
            column: "note".to_owned(),
            to: input("note", "INTEGER"),
        },
        StructureChange::AddIndex {
            table: table.clone(),
            index: IndexInput {
                name: String::new(),
                kind: IndexKind::Primary,
                columns: strings(&["id"]),
            },
        },
        StructureChange::AddForeignKey {
            table,
            key: ForeignKeyInput {
                name: None,
                columns: strings(&["customer_id"]),
                references: "\"main\".\"customers\"".to_owned(),
                referenced_columns: strings(&["id"]),
                on_update: ReferentialAction::NoAction,
                on_delete: ReferentialAction::NoAction,
            },
        },
    ];

    for change in &changes {
        let refused = driver.structure_sql(change).await;
        assert!(
            matches!(refused, Err(DriverError::InvalidChange(_))),
            "{refused:?}"
        );
    }
    driver.close().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_checks_of_a_table() {
    let driver = shop().await;

    let table = driver
        .table_structure("\"main\".\"defaults_and_constraints\"")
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
            "length(code) = 3 AND code = upper(code)",
            "quantity BETWEEN 1 AND 100",
            "discount >= 0 AND discount <= 100",
        ]
        .map(|condition| (None, condition, false))
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn counts_the_rows_of_a_table_a_filter_and_a_view() {
    let driver = shop().await;

    let all = driver
        .count_rows("all", "\"main\".\"page_views\"", "")
        .await;
    let some = driver
        .count_rows("some", "\"main\".\"page_views\"", "id <= 10")
        .await;
    let none = driver
        .count_rows("none", "\"main\".\"customer_revenue\"", "1 = 0")
        .await;
    let injected = driver
        .count_rows("bad", "\"main\".\"page_views\"", "1 = 1; DROP TABLE x")
        .await;

    driver.close().await;
    assert_eq!([all, some, none], [Ok(100_000.0), Ok(10.0), Ok(0.0)]);
    assert!(matches!(injected, Err(DriverError::InvalidFilter(_))));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_triggers_with_their_source_and_no_functions_or_types() {
    let driver = shop().await;

    let objects = driver.schema_objects("\"main\"").await.unwrap();

    driver.close().await;
    let trigger = objects
        .triggers
        .iter()
        .find(|trigger| trigger.name == "products_price_history")
        .unwrap();
    assert_eq!(
        (
            trigger.table.as_str(),
            trigger.timing.as_str(),
            trigger.events.join(", ")
        ),
        ("\"main\".\"products\"", "AFTER", "UPDATE".to_owned())
    );
    assert!(trigger.source.contains("INSERT INTO price_history"));
    assert_eq!((objects.routines, objects.enums), (None, None));
}
