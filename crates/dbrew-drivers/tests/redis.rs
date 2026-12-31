//! Runs against the seeded Redis from `pnpm db:up`: `pnpm test:db`. Tests that write use the
//! databases 2 and 3, which the seed leaves empty.

use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::sync::Arc;
use std::time::Duration;

use dbrew_core::{
    ConnectionConfig, ConnectionSecrets, Endpoint, Engine, FieldValue, KeyContent, KeyKind,
    KeyQuery, KeyValue, SchemaNodeKind, ServerEndpoint,
};
use dbrew_drivers::{Driver, DriverError, connect, test};
use redis::aio::MultiplexedConnection;
use redis::cmd;

mod common;

use common::password;

const PORT: u16 = 63790;

fn config(database: i32) -> ConnectionConfig {
    ConnectionConfig {
        endpoint: Endpoint::Server(ServerEndpoint {
            host: "localhost".to_owned(),
            port: PORT,
            ssh: None,
        }),
        auth_method: Some("password".to_owned()),
        values: BTreeMap::from([("database".to_owned(), FieldValue::Number(database))]),
        saved_secrets: BTreeSet::new(),
    }
}

fn read_only_user() -> ConnectionConfig {
    let mut config = config(0);
    config.values.insert(
        "user".to_owned(),
        FieldValue::Text("dbrew_readonly".to_owned()),
    );
    config
}

async fn open(database: i32) -> Arc<dyn Driver> {
    connect(
        Engine::Redis,
        &config(database),
        &ConnectionSecrets::default(),
        None,
    )
    .await
    .unwrap()
}

async fn test_error(config: &ConnectionConfig, secrets: &ConnectionSecrets) -> DriverError {
    test(Engine::Redis, config, secrets, None)
        .await
        .unwrap_err()
}

/// A plain connection, to write what a test reads.
async fn writer(database: i32) -> MultiplexedConnection {
    redis::Client::open(format!("redis://localhost:{PORT}/{database}"))
        .unwrap()
        .get_multiplexed_async_connection()
        .await
        .unwrap()
}

/// All keys of a query, page by page, and the number of pages.
async fn all_keys(driver: &Arc<dyn Driver>, mut query: KeyQuery) -> (Vec<(String, KeyKind)>, u32) {
    let mut keys = Vec::new();
    let mut pages = 0;
    loop {
        let page = driver.keys().unwrap().key_page(&query).await.unwrap();
        keys.extend(page.keys.into_iter().map(|key| (key.name, key.kind)));
        pages += 1;
        if page.cursor.is_none() {
            return (keys, pages);
        }
        query.cursor = page.cursor;
    }
}

async fn names(filter: &str, kind: Option<KeyKind>) -> BTreeSet<String> {
    let query = KeyQuery {
        filter: filter.to_owned(),
        kind,
        cursor: None,
    };
    let (keys, _) = all_keys(&open(0).await, query).await;
    keys.into_iter().map(|(name, _)| name).collect()
}

async fn value(key: &str) -> KeyValue {
    let driver = open(0).await;
    driver.keys().unwrap().key_value(key, None).await.unwrap()
}

async fn text(key: &str) -> String {
    match value(key).await.content {
        KeyContent::Text { text, .. } => text,
        other => panic!("{key} is no text: {other:?}"),
    }
}

struct Collection {
    columns: Vec<String>,
    rows: Vec<Vec<Option<String>>>,
    total: f64,
    pages: u32,
}

/// Every row of a collection, page by page.
async fn collection(driver: &Arc<dyn Driver>, key: &str) -> Collection {
    let mut all = Vec::new();
    let mut cursor: Option<String> = None;
    let mut pages = 0;
    loop {
        let value = driver
            .keys()
            .unwrap()
            .key_value(key, cursor.as_deref())
            .await
            .unwrap();
        let KeyContent::Rows {
            columns,
            rows,
            total,
            cursor: next,
        } = value.content
        else {
            panic!("{key} has no rows");
        };
        all.extend(rows);
        pages += 1;
        if next.is_none() {
            return Collection {
                columns: columns.into_iter().map(|column| column.name).collect(),
                rows: all,
                total,
                pages,
            };
        }
        cursor = next;
    }
}

fn first_cells(rows: &[Vec<Option<String>>]) -> Vec<&str> {
    rows.iter().filter_map(|row| row[0].as_deref()).collect()
}

fn row(cells: &[&str]) -> Vec<Option<String>> {
    cells.iter().map(|cell| Some((*cell).to_owned())).collect()
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn tells_the_version_also_to_a_user_that_may_only_read() {
    let result = test(Engine::Redis, &read_only_user(), &password("dbrew"), None)
        .await
        .unwrap();

    assert!(result.server.starts_with("Redis 8."), "{}", result.server);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_why_it_could_not_connect() {
    let none = ConnectionSecrets::default();
    let mut closed = config(0);
    if let Endpoint::Server(server) = &mut closed.endpoint {
        server.port = 1;
    }

    let wrong_password = test_error(&read_only_user(), &password("wrong")).await;
    let no_database = test_error(&config(99), &none).await;
    let unreachable = test_error(&closed, &none).await;

    assert_eq!(
        wrong_password.to_string(),
        "WRONGPASS invalid username-password pair or user is disabled."
    );
    assert_eq!(no_database.to_string(), "DB index is out of range");
    assert!(
        matches!(&unreachable, DriverError::Unreachable { address, .. } if address == "localhost:1"),
        "{unreachable:?}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn shows_the_database_with_its_number_of_keys() {
    let schema = open(15).await.schema().await.unwrap();

    assert_eq!(schema.len(), 1);
    assert_eq!(schema[0].kind, SchemaNodeKind::Keys);
    assert_eq!(schema[0].label, "Database 15");
    assert_eq!(schema[0].detail.as_deref(), Some("1 key"));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn has_no_sql() {
    let driver = open(0).await;

    let error = driver.sql().err().unwrap();

    assert!(matches!(error, DriverError::Forbidden(_)), "{error:?}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn pages_through_many_keys_without_a_gap() {
    let query = KeyQuery {
        filter: "shop:stock:*".to_owned(),
        ..KeyQuery::default()
    };

    let (keys, pages) = all_keys(&open(0).await, query).await;

    let found: HashSet<_> = keys.into_iter().map(|(name, _)| name).collect();
    let expected: HashSet<_> = (1..=10_000).map(|id| format!("shop:stock:{id}")).collect();
    assert_eq!(found, expected);
    assert!(pages > 5, "{pages}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lists_the_keys_of_one_kind() {
    assert_eq!(
        names("", Some(KeyKind::Json)).await,
        BTreeSet::from(["shop:json:product:1".to_owned()])
    );
    assert_eq!(
        names("shop:*", Some(KeyKind::Stream)).await,
        BTreeSet::from(["shop:events".to_owned()])
    );
    assert_eq!(
        names("", Some(KeyKind::Other)).await,
        BTreeSet::from([
            "shop:bloom:emails".to_owned(),
            "shop:timeseries:cpu".to_owned(),
            "shop:vectorset:products".to_owned(),
        ])
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_a_key_by_the_name_it_is_listed_with() {
    let long = format!("shop:long-key:{}", "k".repeat(500));
    let cases = [
        ("shop:key with*", "shop:key with spaces", "spaces"),
        ("shop:ключ*", "shop:ключ:🔑", "unicode-key"),
        (
            "shop:binary-key*",
            "shop:binary-key:\\x00\\xff",
            "binary-key",
        ),
        ("shop::*", "shop::empty-segment", "empty-segment"),
        ("empty-seg", "shop::empty-segment", "empty-segment"),
        ("key:\\x00\\xff", "shop:binary-key:\\x00\\xff", "binary-key"),
        ("shop:trailing*", "shop:trailing-colon:", "trailing"),
        ("shop:long-key:*", &long, "long key"),
    ];
    for (filter, name, expected) in cases {
        assert_eq!(names(filter, None).await, BTreeSet::from([name.to_owned()]));
        assert_eq!(text(name).await, expected);
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_strings_as_text() {
    assert_eq!(text("shop:string:empty").await, "");
    assert_eq!(text("shop:string:big-number").await, "9007199254740993");
    assert_eq!(
        text("shop:string:multiline").await,
        "Line 1\nLine 2\r\nTab\there"
    );
    assert_eq!(
        text("shop:string:unicode").await,
        "Árvíztűrő tükörfúrógép 日本語 مرحبا 🍺"
    );
    assert_eq!(
        text("shop:string:binary").await,
        "\\x00\\xff\\xfe\\x01binary\\x00"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_only_the_start_of_a_huge_string() {
    let whole = value("shop:string:large").await;
    let mut writer = writer(2).await;
    let long = format!("a{}", "é".repeat(600_000));
    let _: () = cmd("SET")
        .arg("test:huge")
        .arg(&long)
        .query_async(&mut writer)
        .await
        .unwrap();

    let cut = open(2)
        .await
        .keys()
        .unwrap()
        .key_value("test:huge", None)
        .await
        .unwrap();
    let _: () = cmd("DEL")
        .arg("test:huge")
        .query_async(&mut writer)
        .await
        .unwrap();

    assert!(
        matches!(whole.content, KeyContent::Text { ref text, truncated: false, .. } if text.len() == 1_040_000)
    );
    let KeyContent::Text {
        text,
        length,
        truncated,
    } = cut.content
    else {
        panic!("no text");
    };
    assert!(truncated);
    assert_eq!(length, 1_200_001.0);
    assert_eq!(text.len(), 1024 * 1024 - 1);
    assert!(long.starts_with(&text));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_a_json_document() {
    let product = value("shop:json:product:1").await;

    assert_eq!(product.kind, KeyKind::Json);
    let KeyContent::Text { text, .. } = product.content else {
        panic!("no text");
    };
    assert!(text.starts_with("{\n  \"sku\": \"SKU-0001\",\n"), "{text}");
    let document: serde_json::Value = serde_json::from_str(&text).unwrap();
    assert_eq!(document["stock"]["BUD"], 3);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn pages_through_large_collections_without_a_gap() {
    let driver = open(0).await;
    let cases = [
        ("shop:hash:large", "field:", 5_000),
        ("shop:set:large", "member:", 5_000),
        ("shop:zset:large", "player:", 5_000),
    ];
    for (key, prefix, count) in cases {
        let found = collection(&driver, key).await;

        let members: HashSet<_> = first_cells(&found.rows)
            .into_iter()
            .map(str::to_owned)
            .collect();
        let expected: HashSet<_> = (1..=count).map(|id| format!("{prefix}{id}")).collect();
        assert_eq!(members, expected, "{key}");
        assert_eq!(found.total, f64::from(count), "{key}");
        assert!(found.pages > 2, "{key}: {}", found.pages);
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_a_list_in_its_order() {
    let list = collection(&open(0).await, "shop:list:large").await;

    let expected: Vec<_> = (0..10_000)
        .map(|index| row(&[&index.to_string(), &format!("job:{}", index + 1)]))
        .collect();
    assert_eq!(list.columns, ["Index", "Value"]);
    assert!(list.rows == expected);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_a_sorted_set_by_score() {
    let set = collection(&open(0).await, "shop:zset:special").await;

    assert_eq!(set.columns, ["Member", "Score"]);
    assert_eq!(
        set.rows,
        [
            row(&["minus-infinity", "-inf"]),
            row(&["negative", "-1.5"]),
            row(&["zero", "0"]),
            row(&["pi", "3.141592653589793"]),
            row(&["infinity", "inf"]),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn shows_which_fields_of_a_hash_expire() {
    let mut writer = writer(2).await;
    let _: () = redis::pipe()
        .cmd("HSET")
        .arg(&["test:fields", "token", "abc", "permanent", "ghi"])
        .cmd("HEXPIRE")
        .arg(&["test:fields", "600", "FIELDS", "1", "token"])
        .query_async(&mut writer)
        .await
        .unwrap();

    let hash = collection(&open(2).await, "test:fields").await;
    let _: () = cmd("DEL")
        .arg("test:fields")
        .query_async(&mut writer)
        .await
        .unwrap();

    let ttls: BTreeMap<_, _> = hash
        .rows
        .iter()
        .map(|row| (row[0].as_deref().unwrap(), row[2].as_deref()))
        .collect();
    let token: i64 = ttls["token"].unwrap().parse().unwrap();
    assert_eq!(hash.columns, ["Field", "Value", "TTL"]);
    assert!((590..=600).contains(&token), "{token}");
    assert_eq!(ttls["permanent"], None);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_a_stream_from_its_newest_entry() {
    let stream = collection(&open(0).await, "shop:events").await;

    assert_eq!(stream.columns, ["ID", "Fields"]);
    assert_eq!(stream.total, 3.0);
    let fields: Vec<_> = stream
        .rows
        .iter()
        .map(|row| row[1].as_deref().unwrap())
        .collect();
    assert_eq!(
        fields,
        [
            r#"{"type": "order.shipped", "order_id": "1", "carrier": "DHL"}"#,
            r#"{"type": "order.paid", "order_id": "1"}"#,
            r#"{"type": "order.placed", "order_id": "1"}"#,
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn pages_through_a_stream_without_a_gap() {
    let mut writer = writer(2).await;
    let mut add = redis::pipe();
    add.cmd("DEL").arg("test:stream");
    for id in 1..=1_200 {
        add.cmd("XADD")
            .arg("test:stream")
            .arg(format!("{id}-0"))
            .arg("n")
            .arg(id);
    }
    let _: () = add.query_async(&mut writer).await.unwrap();

    let stream = collection(&open(2).await, "test:stream").await;
    let _: () = cmd("DEL")
        .arg("test:stream")
        .query_async(&mut writer)
        .await
        .unwrap();

    let expected: Vec<_> = (1..=1_200).rev().map(|id| format!("{id}-0")).collect();
    assert_eq!(first_cells(&stream.rows), expected);
    assert_eq!(stream.pages, 3);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn names_a_type_it_cannot_show() {
    for (key, type_name) in [
        ("shop:timeseries:cpu", "TSDB-TYPE"),
        ("shop:bloom:emails", "MBbloom--"),
        ("shop:vectorset:products", "vectorset"),
    ] {
        let value = value(key).await;

        assert_eq!(value.type_name, type_name);
        assert_eq!(value.content, KeyContent::Unsupported);
        assert!(value.size_bytes.is_some_and(|size| size > 0.0));
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn tells_how_long_a_key_has_left() {
    let mut writer = writer(2).await;
    let _: () = cmd("SET")
        .arg(&["test:ttl", "soon", "PX", "300"])
        .query_async(&mut writer)
        .await
        .unwrap();
    let driver = open(2).await;
    let read = || driver.keys().unwrap().key_value("test:ttl", None);

    let before = read().await.unwrap();
    tokio::time::sleep(Duration::from_millis(400)).await;
    let after = read().await;

    assert!(before.ttl_ms.is_some_and(|ttl| ttl > 0.0 && ttl <= 300.0));
    assert_eq!(after, Err(DriverError::UnknownKey("test:ttl".to_owned())));
    assert_eq!(value("shop:ttl:persistent").await.ttl_ms, None);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_user_that_may_only_read_can_browse() {
    let driver = connect(Engine::Redis, &read_only_user(), &password("dbrew"), None)
        .await
        .unwrap();
    let keys = driver.keys().unwrap();

    let schema = driver.schema().await;
    let page = keys.key_page(&KeyQuery::default()).await.unwrap();
    let mut kinds = Vec::new();
    for key in [
        "shop:string:json",
        "shop:list:large",
        "shop:set:large",
        "shop:hash:large",
        "shop:zset:large",
        "shop:events",
        "shop:json:product:1",
        "shop:timeseries:cpu",
    ] {
        kinds.push(keys.key_value(key, None).await.unwrap().kind);
    }

    assert!(schema.is_ok());
    assert!(!page.keys.is_empty());
    assert_eq!(
        kinds,
        [
            KeyKind::String,
            KeyKind::List,
            KeyKind::Set,
            KeyKind::Hash,
            KeyKind::SortedSet,
            KeyKind::Stream,
            KeyKind::Json,
            KeyKind::Other,
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn connects_again_after_the_connection_was_lost() {
    let driver = open(3).await;
    let mut admin = writer(0).await;
    let clients: String = cmd("CLIENT")
        .arg("LIST")
        .query_async(&mut admin)
        .await
        .unwrap();
    let ids: Vec<_> = clients
        .lines()
        .filter(|client| client.contains(" db=3 "))
        .filter_map(|client| client.split_whitespace().next()?.strip_prefix("id="))
        .collect();
    assert!(!ids.is_empty());
    for id in ids {
        let _: i64 = cmd("CLIENT")
            .arg(&["KILL", "ID", id])
            .query_async(&mut admin)
            .await
            .unwrap();
    }

    let _ = driver.schema().await;
    let again = driver.schema().await;

    assert!(again.is_ok(), "{again:?}");
}
