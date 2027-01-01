//! Runs against the seeded MariaDB from `pnpm db:up`: `pnpm test:db`.

use dbrew_core::{
    ColumnInput, ColumnKey, DataKind, Engine, ForeignKeyInput, IndexInput, IndexKind, Property,
    QueryResult, ReadOnlyReason, ReferentialAction, RelationKind, RelationSummary, RoutineKind,
    RowChange, SchemaNodeKind, SchemaStructure, StructureChange, TableQuery, TableSort,
};
use dbrew_drivers::{DriverError, test};

mod common;

use common::{
    NASTY, Server, SqlConnection, cells, child, labels, names, offered, password, rows,
    run_shown_changes, save_offered_values, shown_rows, texts,
};

const DB: Server = Server {
    engine: Engine::Mariadb,
    port: 33062,
};

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_the_server_version_when_the_test_succeeds() {
    let result = test(Engine::Mariadb, &DB.shop(), &password("dbrew"), None)
        .await
        .unwrap();

    assert!(result.server.starts_with("MariaDB 11.8"), "{result:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_wrong_password_with_the_message_of_the_server() {
    let error = DB.test_error(&DB.shop(), "wrong").await.to_string();

    assert!(
        error.starts_with("Access denied for user 'dbrew'@"),
        "{error}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_an_unknown_database() {
    let error = DB.test_error(&DB.config("dbrew", "missing"), "dbrew").await;

    assert_eq!(
        error.to_string(),
        "Access denied for user 'dbrew'@'%' to database 'missing'"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_closed_port_at_once() {
    let closed = Server { port: 33069, ..DB };
    let error = closed.test_error(&closed.shop(), "dbrew").await;

    assert!(
        matches!(&error, DriverError::Unreachable { address, .. } if address == "localhost:33069"),
        "{error:?}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_only_the_database_of_the_connection() {
    let schema = DB.schema(&DB.shop()).await;

    assert_eq!(labels(&schema), ["shop"]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_every_database_the_user_sees_without_one() {
    let schema = DB.schema(&DB.config("dbrew", "")).await;

    assert_eq!(labels(&schema), ["playground", "reporting", "shop"]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_columns_with_their_type_and_keys() {
    let schema = DB.schema(&DB.shop()).await;

    let orders = child(&child(&schema, "shop").children, "orders");
    let id = child(&orders.children, "id");
    let customer = child(&orders.children, "customer_id");
    let status = child(&orders.children, "status");
    assert_eq!(
        (
            id.kind,
            customer.kind,
            customer.id.as_str(),
            status.detail.as_deref()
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
            "`shop`.`orders`.`customer_id`",
            Some("enum('pending','paid','shipped','cancelled')")
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn puts_views_in_a_folder() {
    let schema = DB.schema(&DB.config("dbrew", "reporting")).await;

    let views = child(&child(&schema, "reporting").children, "Views");
    assert_eq!(
        labels(&views.children),
        ["customer_revenue", "monthly_sales"]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_a_system_versioned_table_as_a_table_and_leaves_out_sequences() {
    let schema = DB.schema(&DB.shop()).await;

    let shop = &child(&schema, "shop").children;
    assert_eq!(
        (
            child(shop, "versioned_prices").kind,
            shop.iter().any(|node| node.label == "invoice_numbers")
        ),
        (SchemaNodeKind::Table, false)
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn edits_a_system_versioned_table() {
    let driver = DB.driver(&DB.shop()).await;
    let table = "`shop`.`versioned_prices`";
    let update = RowChange::Update {
        key: vec!["SKU-0002".to_owned()],
        values: texts(&[("price", Some("21.50"))]),
    };

    let saved = driver.apply_changes(table, &[update]).await;
    let page = driver.table_page(table, &rows(5)).await.unwrap();
    driver.close().await;

    assert_eq!(
        (saved, page.read_only, cells(&page)),
        (
            Ok(()),
            None,
            vec![
                vec![Some("SKU-0001"), Some("12.99")],
                vec![Some("SKU-0002"), Some("21.50")]
            ]
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn quotes_awkward_names_in_node_ids() {
    let schema = DB.schema(&DB.shop()).await;

    let shop = &child(&schema, "shop").children;
    let weird = child(shop, "Weird Names");
    assert_eq!(
        (
            weird.id.as_str(),
            child(&weird.children, "back`tick").id.as_str(),
            child(shop, "order").id.as_str()
        ),
        (
            "`shop`.`Weird Names`",
            "`shop`.`Weird Names`.`back``tick`",
            "`shop`.`order`"
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn tells_whether_a_foreign_key_is_unique_and_whether_it_takes_null() {
    let driver = DB.driver(&DB.shop()).await;

    let keys = driver.foreign_keys().await.unwrap();

    driver.close().await;
    let found: Vec<_> = ["`shop`.`products`", "`shop`.`orders`"]
        .into_iter()
        .map(|table| {
            let key = keys.iter().find(|key| key.table == table).unwrap();
            (table, key.unique, key.nullable)
        })
        .collect();
    assert_eq!(
        found,
        [
            ("`shop`.`products`", false, true),
            ("`shop`.`orders`", false, false),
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
            column("`shop`.`customers`", "email"),
            column("`shop`.`customers`", "country"),
            column("`shop`.`orders`", "customer_id"),
            column("`shop`.`orders`", "status"),
            column("`shop`.`orders`", "placed_at"),
        ],
        [
            (false, true, true),
            (true, false, false),
            (false, false, true),
            (false, false, true),
            (false, false, false),
        ]
    );
    assert!(table("`shop`.`page_views`").rows.is_some());
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_foreign_keys_with_the_table_they_point_to() {
    let driver = DB.driver(&DB.shop()).await;

    let keys = driver.foreign_keys().await.unwrap();

    driver.close().await;
    let key = keys
        .iter()
        .find(|key| key.table == "`shop`.`product_tags`")
        .unwrap();
    assert_eq!(
        (
            key.columns.as_slice(),
            key.references.as_str(),
            key.referenced_columns.as_slice()
        ),
        (
            ["product_id".to_owned()].as_slice(),
            "`shop`.`products`",
            ["id".to_owned()].as_slice()
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn loads_the_first_rows_of_a_table_in_key_order() {
    let page = DB
        .page(&DB.shop(), "`shop`.`page_views`", &rows(3))
        .await
        .unwrap();

    let keys: Vec<_> = page.rows.iter().map(|row| row.key.join(",")).collect();
    assert_eq!(
        (
            keys,
            page.has_more,
            page.estimated_rows.is_some(),
            page.read_only
        ),
        (
            vec!["1".to_owned(), "2".to_owned(), "3".to_owned()],
            true,
            true,
            None
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn describes_the_columns_of_a_table() {
    let page = DB
        .page(&DB.shop(), "`shop`.`customers`", &rows(1))
        .await
        .unwrap();

    let id = &page.columns[0];
    let country = &page.columns[3];
    let opt_in = &page.columns[4];
    assert_eq!(
        (
            id.name.as_str(),
            id.primary_key,
            id.has_default,
            id.kind,
            country.data_type.as_str(),
            country.nullable,
            opt_in.kind
        ),
        (
            "id",
            true,
            true,
            DataKind::Number,
            "char(2)",
            true,
            DataKind::Bool
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn treats_generated_columns_as_read_only() {
    let page = DB
        .page(&DB.shop(), "`shop`.`all_types`", &rows(1))
        .await
        .unwrap();

    let generated: Vec<&str> = page
        .columns
        .iter()
        .filter(|column| column.generated)
        .map(|column| column.name.as_str())
        .collect();
    assert_eq!(generated, ["c_generated_virtual", "c_generated_stored"]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn marks_foreign_key_columns() {
    let page = DB
        .page(&DB.shop(), "`shop`.`orders`", &rows(1))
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
        .page(&DB.shop(), "`shop`.`customers`", &query)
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
    let page = DB.page(&DB.shop(), "`shop`.`Weird Names`", &rows(5)).await;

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
        .page(&DB.shop(), "`shop`.`customers`", &query)
        .await
        .unwrap_err();

    assert_eq!(
        error.to_string(),
        "Unknown column 'no_such_column' in 'WHERE'"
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
        .page(&DB.shop(), "`shop`.`customers`", &query)
        .await
        .unwrap_err();

    assert!(matches!(error, DriverError::InvalidFilter(_)), "{error:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_a_table_that_does_not_exist() {
    let missing = [
        "`shop`.`missing`",
        "shop.customers",
        "`shop`.`customers`.`id`",
    ];

    for table in missing {
        let error = DB.page(&DB.shop(), table, &rows(5)).await.unwrap_err();

        assert_eq!(error, DriverError::UnknownTable(table.to_owned()));
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_why_rows_cannot_be_edited() {
    let read_only = DB.config("dbrew_readonly", "shop");

    let reasons = [
        DB.page(&DB.shop(), "`reporting`.`customer_revenue`", &rows(1))
            .await,
        DB.page(&DB.shop(), "`shop`.`audit_log`", &rows(1)).await,
        DB.page(&read_only, "`shop`.`customers`", &rows(1)).await,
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
    let table = "`shop`.`customers`";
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
async fn shows_row_changes_as_sql_that_does_the_same() {
    let driver = DB.driver(&DB.shop()).await;
    driver
        .run_query(
            "create",
            "DROP TABLE IF EXISTS preview_scratch; \
             CREATE TABLE preview_scratch (id bigint unsigned PRIMARY KEY, note text, data varbinary(8))",
        )
        .await
        .unwrap();

    let left = run_shown_changes(&driver, "`shop`.`preview_scratch`", NASTY, "0xCAFE").await;
    driver
        .run_query("drop", "DROP TABLE preview_scratch")
        .await
        .unwrap();
    driver.close().await;

    assert_eq!(left, shown_rows("0xCAFE"));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn offers_the_values_an_enum_and_a_boolean_take() {
    let driver = DB.driver(&DB.shop()).await;
    driver
        .run_query(
            "create",
            "DROP TABLE IF EXISTS values_scratch; \
             CREATE TABLE values_scratch (id int PRIMARY KEY, mood ENUM('sad', 'it''s ok'), flag BOOLEAN, tags SET('a', 'b'))",
        )
        .await
        .unwrap();

    let saved = save_offered_values(&driver, "`shop`.`values_scratch`").await;
    driver
        .run_query("drop", "DROP TABLE values_scratch")
        .await
        .unwrap();
    driver.close().await;

    assert_eq!(
        saved,
        [
            offered("mood", &["sad", "it's ok"]),
            offered("flag", &["1", "0"])
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn saves_nothing_when_one_change_fails() {
    let driver = DB.driver(&DB.shop()).await;
    let table = "`shop`.`customers`";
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
        .apply_changes("`shop`.`customers`", &[change])
        .await
        .unwrap_err();
    driver.close().await;

    assert_eq!(
        error.to_string(),
        "Data too long for column 'country' at row 1"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_a_value_of_every_type_as_text() {
    let query = TableQuery {
        filter: "label = 'typical'".to_owned(),
        ..rows(1)
    };

    let page = DB
        .page(&DB.shop(), "`shop`.`all_types`", &query)
        .await
        .unwrap();

    let value = |name: &str| {
        let index = page
            .columns
            .iter()
            .position(|column| column.name == name)
            .unwrap();
        page.rows[0].values[index].as_deref()
    };
    assert_eq!(
        (
            page.rows[0].values.iter().all(Option::is_some),
            value("c_binary"),
            value("c_bit"),
            value("c_point"),
            value("c_latin1"),
            value("c_boolean"),
            value("c_uuid"),
            value("c_inet6")
        ),
        (
            true,
            Some("0xDEADBEEF"),
            Some("10101010"),
            Some("POINT(1.5 2.5)"),
            Some("Café"),
            Some("1"),
            Some("a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"),
            Some("2001:db8::1")
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn writes_back_every_value_it_reads() {
    let driver = DB.driver(&DB.shop()).await;
    let table = "`shop`.`all_types`";
    let typical = TableQuery {
        filter: "label = 'typical'".to_owned(),
        ..rows(1)
    };
    let before = driver.table_page(table, &typical).await.unwrap();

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
    let saved = driver.apply_changes(table, &[update]).await;
    let after = driver.table_page(table, &typical).await.unwrap();
    driver.close().await;

    assert_eq!((saved, cells(&after)), (Ok(()), cells(&before)));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn runs_a_query_and_returns_its_rows_as_text() {
    let result = DB
        .run("SELECT 1 AS one, NULL AS nothing, 'a' || 'b' AS either, 0xCAFE AS bytes")
        .await
        .unwrap();

    assert_eq!(
        (names(&result), &result.rows, result.truncated),
        (
            vec!["one", "nothing", "either", "bytes"],
            &vec![vec![
                Some("1".to_owned()),
                None,
                Some("0".to_owned()),
                Some("0xCAFE".to_owned())
            ]],
            false
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn names_the_type_of_every_query_column() {
    let result = DB
        .run(
            "SELECT id, status, placed_at, note FROM orders LIMIT 1; \
         SELECT c_boolean, c_json, c_varbinary, c_case_sensitive FROM all_types LIMIT 1",
        )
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
            ("boolean", DataKind::Bool),
            ("text", DataKind::Text),
            ("varbinary", DataKind::Other),
            ("varchar", DataKind::Text),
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
async fn counts_the_rows_a_statement_changed() {
    let result = DB
        .run(
            "CREATE TEMPORARY TABLE scratch (n int); \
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
        .run("SELECT 1 AS first; SELECT 2 AS second; SET @x = 1")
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
    let result = DB
        .run("SELECT id FROM page_views LIMIT 10001")
        .await
        .unwrap();

    assert_eq!(
        (result.rows.len(), result.truncated),
        (QueryResult::MAX_ROWS, true)
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reports_sql_the_server_refuses() {
    let error = DB.run("SELECT * FROM nowhere").await.unwrap_err();

    assert_eq!(error.to_string(), "Table 'shop.nowhere' doesn't exist");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_sql_that_leaves_a_transaction_open() {
    let driver = DB.driver(&DB.shop()).await;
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
    let driver = DB.driver(&DB.shop()).await;
    let running = tokio::spawn({
        let driver = driver.clone();
        async move { driver.run_query("slow", "SELECT SLEEP(30) AS slept").await }
    });
    tokio::time::sleep(std::time::Duration::from_millis(500)).await;

    driver.stop_query("slow").await.unwrap();

    let result = tokio::time::timeout(std::time::Duration::from_secs(5), running)
        .await
        .unwrap()
        .unwrap();
    driver.close().await;
    assert_eq!(
        result,
        Err(DriverError::Database(
            "Query execution was interrupted".to_owned()
        ))
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn keeps_a_setting_of_one_run_out_of_the_next() {
    let driver = DB.driver(&DB.shop()).await;
    driver
        .run_query("run", "SET SESSION sql_mode = 'ANSI'")
        .await
        .unwrap();

    let mut modes = Vec::new();
    for _ in 0..5 {
        let result = driver
            .run_query("run", "SELECT @@SESSION.sql_mode")
            .await
            .unwrap();
        modes.extend(result.rows.into_iter().flatten().flatten());
    }
    driver.close().await;

    assert!(modes.iter().all(|mode| !mode.contains("ANSI")), "{modes:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_read_only_run_returns_rows_as_text() {
    let result = DB
        .read_only("SELECT 1 AS one, NULL AS nothing;")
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
        "CREATE TABLE nope (n int)",
        "TRUNCATE tags",
    ];

    for sql in writes {
        let error = DB.read_only(sql).await.unwrap_err().to_string();

        assert!(error.contains("READ ONLY transaction"), "{sql}: {error}");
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
        "SET SESSION TRANSACTION READ WRITE; DELETE FROM categories",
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
async fn a_read_only_run_leaves_nothing_behind_for_the_next_run() {
    let driver = DB.driver(&DB.shop()).await;
    driver
        .run_read_only("run", "SET SESSION TRANSACTION READ WRITE")
        .await
        .unwrap();
    driver.run_read_only("run", "COMMIT").await.unwrap();

    let error = driver
        .run_read_only("run", "DELETE FROM categories")
        .await
        .unwrap_err()
        .to_string();

    driver.close().await;
    assert!(error.contains("READ ONLY transaction"), "{error}");
}

/// What the server reports for a foreign key that says nothing about updates or deletes.
const DEFAULT_RULE: &str = "RESTRICT";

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

    let shop = driver.schema_structure("`shop`").await.unwrap();
    let reporting = driver.schema_structure("`reporting`").await.unwrap();

    driver.close().await;
    let customers = relation(&shop, "customers");
    assert_eq!(
        (
            customers.id.as_str(),
            customers.kind,
            customers.comment.as_deref(),
            customers.data_bytes > Some(0.0),
            customers.index_bytes > Some(0.0),
        ),
        (
            "`shop`.`customers`",
            RelationKind::Table,
            Some("Everyone who signed up, with or without orders."),
            true,
            true
        )
    );
    let revenue = relation(&reporting, "customer_revenue");
    assert_eq!(
        (revenue.kind, revenue.comment.as_deref(), revenue.data_bytes),
        (RelationKind::View, None, None)
    );
    let engine = |name: &str| {
        relation(&shop, name)
            .properties
            .iter()
            .find(|property| property.label == "Engine")
            .map(|property| property.value.as_str())
    };
    assert_eq!(
        [engine("customers"), engine("myisam_table")],
        [Some("InnoDB"), Some("MyISAM")]
    );
    assert!(
        shop.properties
            .contains(&Property::new("Character Set", "utf8mb4")),
        "{:?}",
        shop.properties
    );
    assert!(!shop.support.cascade);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lets_a_user_with_grants_change_a_table_and_one_who_only_reads_nothing() {
    let owner = DB.driver(&DB.shop()).await;
    let reader = DB.driver(&DB.config("dbrew_readonly", "shop")).await;

    let as_owner = owner.schema_structure("`shop`").await.unwrap();
    let as_reader = reader.schema_structure("`shop`").await.unwrap();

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

    let errors = [
        driver.schema_structure("`missing`").await.unwrap_err(),
        driver.schema_structure("shop").await.unwrap_err(),
    ];

    driver.close().await;
    assert_eq!(
        errors,
        [
            DriverError::UnknownSchema("`missing`".to_owned()),
            DriverError::UnknownSchema("shop".to_owned())
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn describes_the_columns_of_a_table_with_defaults_and_comments() {
    let driver = DB.driver(&DB.shop()).await;

    let orders = driver.table_structure("`shop`.`orders`").await.unwrap();
    let customers = driver.table_structure("`shop`.`customers`").await.unwrap();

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
                "bigint(20)",
                false,
                None,
                Some("auto_increment"),
                Some(ColumnKey::Primary)
            ),
            ("public_id", "char(36)", false, None, None, None),
            (
                "customer_id",
                "bigint(20)",
                false,
                None,
                None,
                Some(ColumnKey::Foreign)
            ),
            (
                "status",
                "enum('pending','paid','shipped','cancelled')",
                false,
                Some("'pending'"),
                None,
                None
            ),
            ("placed_at", "datetime(6)", false, None, None, None),
            ("note", "text", true, None, None, None),
        ]
    );
    let column = |name: &str| {
        customers
            .columns
            .iter()
            .find(|column| column.name == name)
            .unwrap()
    };
    assert_eq!(
        (
            column("country").comment.as_deref(),
            column("updated_at").extra.as_deref()
        ),
        (
            Some("ISO 3166-1 alpha-2 code, NULL when unknown."),
            Some("on update current_timestamp(6)")
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn describes_the_indexes_and_foreign_keys_of_a_table() {
    let driver = DB.driver(&DB.shop()).await;

    let orders = driver.table_structure("`shop`.`orders`").await.unwrap();
    let items = driver
        .table_structure("`shop`.`order_items`")
        .await
        .unwrap();

    driver.close().await;
    let indexes: Vec<_> = orders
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
            ("PRIMARY", "id".to_owned(), true, true, Some("BTREE")),
            (
                "orders_customer_fk",
                "customer_id".to_owned(),
                false,
                false,
                Some("BTREE")
            ),
            (
                "orders_status_placed_at_idx",
                "status, placed_at".to_owned(),
                false,
                false,
                Some("BTREE")
            ),
            (
                "public_id",
                "public_id".to_owned(),
                true,
                false,
                Some("BTREE")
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
                Some("order_items_order_fk"),
                "order_id".to_owned(),
                "`shop`.`orders`",
                "id".to_owned(),
                "CASCADE",
                DEFAULT_RULE
            ),
            (
                Some("order_items_product_fk"),
                "product_id".to_owned(),
                "`shop`.`products`",
                "id".to_owned(),
                DEFAULT_RULE,
                DEFAULT_RULE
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
                "`shop`.`customers`",
                "`reporting`.`customer_revenue`",
                "`shop`.`Weird Names`",
            ]),
            cascade: true,
        })
        .await;
    let truncate = driver
        .structure_sql(&StructureChange::Truncate {
            tables: ids(&["`shop`.`orders`", "`shop`.`order_items`"]),
            cascade: false,
            restart_identity: false,
        })
        .await;
    let columns = driver
        .structure_sql(&StructureChange::DropColumns {
            table: "`shop`.`orders`".to_owned(),
            columns: ids(&["note", "placed_at"]),
            cascade: false,
        })
        .await;

    driver.close().await;
    assert_eq!(
        [drop, truncate, columns],
        [
            Ok("DROP TABLE `shop`.`customers`, `shop`.`Weird Names`;\n\
                DROP VIEW `reporting`.`customer_revenue`;"
                .to_owned()),
            Ok("TRUNCATE TABLE `shop`.`orders`;\nTRUNCATE TABLE `shop`.`order_items`;".to_owned()),
            Ok(
                "ALTER TABLE `shop`.`orders` DROP COLUMN `note`, DROP COLUMN `placed_at`;"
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
    let injected_id = "`shop`.`customers`; DROP TABLE `shop`.`orders`";

    let missing = driver.structure_sql(&drop("`shop`.`missing`")).await;
    let injected = driver.structure_sql(&drop(injected_id)).await;
    let view = driver
        .structure_sql(&StructureChange::Truncate {
            tables: vec!["`reporting`.`customer_revenue`".to_owned()],
            cascade: false,
            restart_identity: false,
        })
        .await;

    driver.close().await;
    assert_eq!(
        [missing, injected, view],
        [
            Err(DriverError::UnknownTable("`shop`.`missing`".to_owned())),
            Err(DriverError::UnknownTable(injected_id.to_owned())),
            Err(DriverError::InvalidChange("only a table can be truncated"))
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn runs_the_sql_of_its_changes() {
    let driver = DB.driver(&DB.shop()).await;
    let table = "`shop`.`structure_scratch`".to_owned();
    driver
        .run_query(
            "setup",
            "DROP TABLE IF EXISTS structure_scratch; \
             CREATE TABLE structure_scratch (id INT PRIMARY KEY, a TEXT, b TEXT); \
             INSERT INTO structure_scratch VALUES (1, 'a', 'b'), (2, 'c', 'd');",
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
        .run_query("count", "SELECT count(*) FROM structure_scratch")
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
        .run_query("setup", "DROP TABLE IF EXISTS `Build New`, `Build Old`")
        .await
        .unwrap();
    let old = "`shop`.`Build Old`".to_owned();
    let new = "`shop`.`Build New`".to_owned();

    change(
        &driver,
        StructureChange::CreateTable {
            schema: "`shop`".to_owned(),
            name: "Build Old".to_owned(),
            comment: Some("It's \\ new".to_owned()),
            columns: vec![
                ColumnInput {
                    nullable: false,
                    auto_increment: true,
                    ..input("id", "bigint")
                },
                ColumnInput {
                    default: Some("'5'".to_owned()),
                    ..input("amount", "varchar(20)")
                },
                input("customer", "bigint"),
            ],
            primary_key: strings(&["id"]),
        },
    )
    .await;
    let shop = driver.schema_structure("`shop`").await.unwrap();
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
            to: ColumnInput {
                nullable: false,
                default: Some("7".to_owned()),
                comment: Some("In cents".to_owned()),
                ..input("Total", "int")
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
                default: Some("CURRENT_TIMESTAMP(3)".to_owned()),
                ..input("made_at", "datetime(3)")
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
                references: "`shop`.`customers`".to_owned(),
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
    for index in ["build_plain", "build_unique", "build_customer"] {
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
        StructureChange::Drop {
            relations: vec![new],
            cascade: false,
        },
    )
    .await;
    driver.close().await;

    assert_eq!(
        relation(&shop, "Build Old").comment.as_deref(),
        Some("It's \\ new")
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
            ("id", "bigint(20)", false, None, None),
            ("Total", "int(11)", false, Some("7"), Some("In cents")),
            ("customer", "bigint(20)", true, None, None),
            (
                "made_at",
                "datetime(3)",
                false,
                Some("current_timestamp(3)"),
                None
            ),
        ]
    );
    assert_eq!((built.indexes.len(), built.foreign_keys.len()), (4, 1));
    assert_eq!(
        (stripped.indexes.len(), stripped.foreign_keys.len()),
        (1, 0)
    );
}

/// Every column of the table keeps what the edit does not name: `MODIFY` writes a column anew.
#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn keeps_what_an_edit_of_a_column_does_not_change() {
    let driver = DB.driver(&DB.shop()).await;
    let create = "CREATE TABLE build_keep (id int unsigned NOT NULL AUTO_INCREMENT PRIMARY KEY, \
         a varchar(20) COLLATE utf8mb4_bin DEFAULT 'it\\'s' CHECK (a <> 'z'), \
         d datetime(3) DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3), \
         e varchar(40) DEFAULT (concat('x','y')), b bit(3) DEFAULT b'101', j json)";
    driver
        .run_query(
            "setup",
            &format!("DROP TABLE IF EXISTS build_keep; {create}"),
        )
        .await
        .unwrap();
    let table = "`shop`.`build_keep`".to_owned();
    let definition = async || {
        let shown = driver
            .run_query("show", "SHOW CREATE TABLE build_keep")
            .await
            .unwrap();
        shown.rows[0][1].clone().unwrap()
    };
    let before = definition().await;
    let columns = driver.table_structure(&table).await.unwrap().columns;

    for comment in [Some("noted".to_owned()), None] {
        for column in &columns {
            change(
                &driver,
                StructureChange::EditColumn {
                    table: table.clone(),
                    column: column.name.clone(),
                    to: ColumnInput {
                        nullable: column.nullable,
                        default: column.default.clone(),
                        comment: comment.clone(),
                        ..input(&column.name, &column.data_type)
                    },
                },
            )
            .await;
        }
    }
    let after = definition().await;
    driver
        .run_query("teardown", "DROP TABLE build_keep")
        .await
        .unwrap();
    driver.close().await;

    assert_eq!(after, before);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn only_a_user_with_the_grant_may_create_tables() {
    let owner = DB.driver(&DB.shop()).await;
    let reader = DB.driver(&DB.config("dbrew_readonly", "shop")).await;

    let allowed = [
        owner.schema_structure("`shop`").await.unwrap().can_create,
        reader.schema_structure("`shop`").await.unwrap().can_create,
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
        .table_structure("`shop`.`defaults_and_constraints`")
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
            ("code", "`code` regexp '^[A-Z]{3}$'"),
            ("discount", "`discount` >= 0 and `discount` <= 100"),
            ("quantity", "`quantity` between 1 and 100"),
        ]
        .map(|(name, condition)| (Some(name), condition, false))
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn counts_the_rows_of_a_table_a_filter_and_a_view() {
    let driver = DB.driver(&DB.shop()).await;

    let all = driver.count_rows("all", "`shop`.`page_views`", "").await;
    let some = driver
        .count_rows("some", "`shop`.`page_views`", "id <= 10")
        .await;
    let none = driver
        .count_rows("none", "`reporting`.`customer_revenue`", "1 = 0")
        .await;
    let injected = driver
        .count_rows("bad", "`shop`.`page_views`", "1 = 1; DROP TABLE x")
        .await;

    driver.close().await;
    assert_eq!([all, some, none], [Ok(100_000.0), Ok(10.0), Ok(0.0)]);
    assert!(matches!(injected, Err(DriverError::InvalidFilter(_))));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn adds_a_check_that_holds_and_drops_it() {
    let driver = DB.driver(&DB.shop()).await;
    let table = "`shop`.`build_check`".to_owned();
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
async fn lists_procedures_and_triggers_with_their_source() {
    let driver = DB.driver(&DB.shop()).await;
    driver
        .run_query("setup", "DROP PROCEDURE IF EXISTS build_total")
        .await
        .unwrap();
    driver
        .run_query(
            "setup",
            "CREATE PROCEDURE build_total(IN customer bigint, OUT total int) COMMENT 'Orders' \
             READS SQL DATA SELECT count(*) INTO total FROM orders WHERE customer_id = customer",
        )
        .await
        .unwrap();

    let schema = driver.schema().await.unwrap();
    let objects = driver.schema_objects("`shop`").await.unwrap();
    driver
        .run_query("teardown", "DROP PROCEDURE build_total")
        .await
        .unwrap();

    driver.close().await;
    let routines = objects.routines.unwrap();
    let total = routines
        .iter()
        .find(|routine| routine.name == "build_total")
        .unwrap();
    let tree = child(&child(&schema, "shop").children, "Functions");
    assert_eq!(total.id, child(&tree.children, "build_total").id);
    assert_eq!(
        (total.kind, total.comment.as_deref()),
        (RoutineKind::Procedure, Some("Orders"))
    );
    let source = total.source.as_deref().unwrap();
    assert!(
        source.starts_with("CREATE PROCEDURE `build_total`(IN customer bigint"),
        "{source}"
    );
    assert!(source.ends_with("WHERE customer_id = customer"), "{source}");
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
        ("`shop`.`products`", "AFTER", "UPDATE".to_owned())
    );
    assert!(trigger.source.contains("INSERT INTO price_history"));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_values_of_an_enum_column() {
    let driver = DB.driver(&DB.shop()).await;

    let orders = driver.table_structure("`shop`.`orders`").await.unwrap();

    driver.close().await;
    let listed: Vec<_> = orders
        .columns
        .into_iter()
        .filter_map(|column| Some((column.name, column.values?)))
        .collect();
    assert_eq!(
        listed,
        [(
            "status".to_owned(),
            strings(&["pending", "paid", "shipped", "cancelled"])
        )]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn creates_a_database_with_an_encoding_and_a_collation() {
    let driver = DB.driver(&DB.config("root", "")).await;
    let options = driver.database_options().await.unwrap();
    driver
        .run_query("setup", "DROP DATABASE IF EXISTS `Create New`")
        .await
        .unwrap();

    change(
        &driver,
        StructureChange::CreateDatabase {
            name: "Create New".to_owned(),
            encoding: Some("latin1".to_owned()),
            collation: Some("latin1_bin".to_owned()),
        },
    )
    .await;

    let created = driver
        .run_query(
            "read",
            "SELECT DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME \
             FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = 'Create New'",
        )
        .await
        .unwrap();
    let schema = driver.schema().await.unwrap();
    driver
        .run_query("cleanup", "DROP DATABASE `Create New`")
        .await
        .unwrap();
    driver.close().await;

    assert_eq!(
        created.rows,
        [[Some("latin1".to_owned()), Some("latin1_bin".to_owned())]]
    );
    assert!(labels(&schema).contains(&"Create New"));
    assert_eq!(
        (
            options.default_encoding.as_str(),
            options.shows_every_database
        ),
        ("utf8mb4", true)
    );
    let latin1 = options
        .encodings
        .iter()
        .find(|entry| entry.name == "latin1");
    assert!(latin1.is_some_and(|entry| entry.collations.contains(&"latin1_bin".to_owned())));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_connection_to_one_database_does_not_show_a_new_one() {
    let driver = DB.driver(&DB.shop()).await;

    let options = driver.database_options().await.unwrap();

    driver.close().await;
    assert!(!options.shows_every_database);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn creates_a_database_with_every_collation_of_the_default_encoding() {
    let driver = DB.driver(&DB.config("root", "")).await;
    let options = driver.database_options().await.unwrap();
    let default = options
        .encodings
        .iter()
        .find(|entry| entry.name == options.default_encoding)
        .unwrap();

    for collation in &default.collations {
        let sql = driver
            .structure_sql(&StructureChange::CreateDatabase {
                name: "Create Collation".to_owned(),
                encoding: None,
                collation: Some(collation.clone()),
            })
            .await
            .unwrap();
        driver
            .run_query("run", &format!("{sql} DROP DATABASE `Create Collation`;"))
            .await
            .unwrap_or_else(|error| panic!("{error}: {sql}"));
    }
    driver.close().await;
}
