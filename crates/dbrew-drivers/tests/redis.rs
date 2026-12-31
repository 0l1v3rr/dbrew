//! Runs against the seeded Redis from `pnpm db:up`: `pnpm test:db`. Tests that write use the
//! databases 2 and 3, which the seed leaves empty.

use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::sync::Arc;
use std::time::Duration;

use dbrew_core::{
    ConnectionConfig, ConnectionSecrets, Endpoint, Engine, EntryChange, FieldValue, KeyChange,
    KeyContent, KeyKind, KeyQuery, KeyValue, QueryResult, SchemaNodeKind, ServerEndpoint,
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
        binary,
    } = cut.content
    else {
        panic!("no text");
    };
    assert!(truncated && !binary);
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

    let again = driver.schema().await;

    assert!(again.is_ok(), "{again:?}");
}

async fn read_only(text: &str) -> Result<QueryResult, DriverError> {
    open(0).await.run_read_only("run", text).await
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn runs_commands_and_shows_the_last_reply() {
    let driver = open(2).await;

    let result = driver
        .run_query(
            "run",
            "# a note\nDEL test:run\nHSET test:run name \"Ada L\" age 36\nHGETALL test:run",
        )
        .await
        .unwrap();
    let deleted = driver.run_query("run", "DEL test:run").await.unwrap();

    assert_eq!(common::names(&result), ["Field", "Value"]);
    assert_eq!(result.rows, [row(&["name", "Ada L"]), row(&["age", "36"])]);
    assert_eq!(deleted.rows, [row(&["1"])]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn shows_members_with_their_scores_as_a_table() {
    let scores = read_only("ZRANGE shop:zset:special 0 2 WITHSCORES")
        .await
        .unwrap();

    assert_eq!(
        scores.rows,
        [
            row(&["minus-infinity", "-inf"]),
            row(&["negative", "-1.5"]),
            row(&["zero", "0"]),
        ]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_run_leaves_nothing_behind_for_the_next_one() {
    let driver = open(0).await;

    driver.run_query("run", "SELECT 15").await.unwrap();
    let size = driver.run_query("run", "DBSIZE").await.unwrap();
    let transaction = driver.run_query("run", "MULTI\nPING\nEXEC").await.unwrap();

    assert_ne!(size.rows, [row(&["1"])]);
    assert_eq!(transaction.rows, [row(&["PONG"])]);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_which_command_failed_and_that_the_others_did_run() {
    let error = open(0)
        .await
        .run_query("run", "PING\nLPUSH shop:string:counter x")
        .await
        .unwrap_err()
        .to_string();

    assert!(error.starts_with("WRONGTYPE"), "{error}");
    assert!(
        error.ends_with("(command 2 of 2; the ones before it did run)"),
        "{error}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn stops_a_command_that_waits() {
    let driver = open(2).await;
    let waiting = Arc::clone(&driver);
    let run = tokio::spawn(async move { waiting.run_query("wait", "BLPOP test:never 0").await });
    tokio::time::sleep(Duration::from_millis(300)).await;

    driver.stop_query("wait").await.unwrap();
    let error = tokio::time::timeout(Duration::from_secs(2), run)
        .await
        .unwrap()
        .unwrap()
        .unwrap_err();

    assert_eq!(error.to_string(), "the run was stopped");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn refuses_a_command_that_never_ends() {
    let driver = open(0).await;
    for text in ["MONITOR", "subscribe news", "PING\nPSUBSCRIBE *"] {
        let error = driver.run_query("run", text).await.unwrap_err().to_string();

        assert!(error.contains("does not end"), "{text}: {error}");
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn read_only_runs_every_kind_of_read() {
    for text in [
        "GET shop:string:counter",
        "get shop:string:counter",
        "SCAN 0 MATCH shop:* COUNT 10",
        "HGETALL shop:customer:1",
        "XREVRANGE shop:events + - COUNT 1",
        "XINFO STREAM shop:events",
        "MEMORY USAGE shop:tags",
        "OBJECT ENCODING shop:tags",
        "JSON.GET shop:json:product:1",
        "TS.RANGE shop:timeseries:cpu - + COUNT 1",
        "VCARD shop:vectorset:products",
        "DBSIZE",
        "INFO server",
    ] {
        let result = read_only(text).await;

        assert!(result.is_ok(), "{text}: {result:?}");
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn read_only_refuses_everything_else() {
    let mut check = writer(0).await;
    let size = |connection: MultiplexedConnection| async move {
        let mut connection = connection;
        cmd("DBSIZE")
            .query_async::<u64>(&mut connection)
            .await
            .unwrap()
    };
    let before = size(check.clone()).await;
    for text in [
        "SET shop:string:counter 1",
        "DEL shop:tags",
        "\"DEL\" shop:tags",
        "GETDEL shop:tags",
        "GETEX shop:string:counter EX 1",
        "EXPIRE shop:tags 1",
        "RENAME shop:tags shop:gone",
        "SORT shop:tags ALPHA STORE shop:sorted",
        "ZRANGESTORE shop:copy shop:leaderboard 0 1",
        "XREADGROUP GROUP workers w COUNT 1 STREAMS shop:events >",
        "JSON.SET shop:json:product:1 $.price 1",
        "MULTI",
        "FLUSHDB",
        "FLUSHALL",
        "SELECT 1",
        "PUBLISH news x",
        "EVAL \"return redis.call('DEL', KEYS[1])\" 1 shop:tags",
        "EVAL_RO \"while true do end\" 0",
        "FCALL_RO f 0",
        "SCRIPT FLUSH",
        "FUNCTION FLUSH",
        "KEYS *",
        "CONFIG GET requirepass",
        "CONFIG SET maxmemory 1",
        "ACL LIST",
        "CLIENT LIST",
        "CLIENT KILL ID 1",
        "MEMORY PURGE",
        "DEBUG SLEEP 1",
        "SHUTDOWN NOSAVE",
        "SAVE",
        "AUTH default x",
        "NOSUCH command",
    ] {
        let result = read_only(text).await;

        assert!(result.is_err(), "{text}: {result:?}");
    }
    let two = read_only("PING\nDEL shop:tags").await.unwrap_err();

    assert!(two.to_string().contains("one command"), "{two}");
    assert_eq!(size(check.clone()).await, before);
    let counter: String = cmd("GET")
        .arg("shop:string:counter")
        .query_async(&mut check)
        .await
        .unwrap();
    assert_eq!(counter, "42");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_user_that_may_only_read_can_run_commands() {
    let driver = connect(Engine::Redis, &read_only_user(), &password("dbrew"), None)
        .await
        .unwrap();

    let read = driver.run_read_only("run", "GET shop:string:counter").await;
    let write = driver.run_query("run", "SET shop:string:counter 1").await;

    assert_eq!(read.unwrap().rows, [row(&["42"])]);
    assert!(write.unwrap_err().to_string().starts_with("NOPERM"));
}

/// A key for a test that writes, in database 2, with the commands that make it.
struct Scratch {
    driver: Arc<dyn Driver>,
    writer: MultiplexedConnection,
    key: String,
}

impl Scratch {
    async fn new(key: &str, commands: &str) -> Self {
        let mut writer = writer(2).await;
        let _: () = cmd("DEL").arg(key).query_async(&mut writer).await.unwrap();
        let driver = open(2).await;
        if !commands.is_empty() {
            driver.run_query("make", commands).await.unwrap();
        }
        Self {
            driver,
            writer,
            key: key.to_owned(),
        }
    }

    async fn commands(&self, change: &KeyChange) -> Result<String, DriverError> {
        self.driver
            .keys()
            .unwrap()
            .key_change_commands(change)
            .await
    }

    /// Shows the commands and runs them, as the app does.
    async fn change(&self, change: KeyChange) -> Result<String, DriverError> {
        let shown = self.commands(&change).await?;
        self.driver
            .keys()
            .unwrap()
            .change_key(&change, &shown)
            .await?;
        Ok(shown)
    }

    async fn entries(&self, changes: Vec<EntryChange>) -> Result<String, DriverError> {
        self.change(KeyChange::SetEntries {
            key: self.key.clone(),
            changes,
        })
        .await
    }

    async fn reply<T: redis::FromRedisValue>(&mut self, words: &[&str]) -> T {
        let mut command = redis::Cmd::new();
        command.arg(words);
        command.query_async(&mut self.writer).await.unwrap()
    }

    async fn drop(mut self) {
        let key = self.key.clone();
        let _: i64 = self.reply(&["DEL", &key]).await;
    }
}

fn texts(cells: &[&str]) -> Vec<String> {
    cells.iter().map(|cell| (*cell).to_owned()).collect()
}

fn insert(values: &[&str]) -> EntryChange {
    EntryChange::Insert {
        values: texts(values),
    }
}

fn update(from: &[&str], to: &[&str]) -> EntryChange {
    EntryChange::Update {
        from: texts(from),
        to: texts(to),
    }
}

fn delete(from: &[&str]) -> EntryChange {
    EntryChange::Delete { from: texts(from) }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn edits_a_text_and_keeps_its_expiry() {
    let mut scratch = Scratch::new("edit:text", "SET edit:text old EX 1000").await;
    let set = |from: &str, to: &str| KeyChange::SetText {
        key: "edit:text".to_owned(),
        from: from.to_owned(),
        to: to.to_owned(),
    };

    let shown = scratch.change(set("old", "new \"one\"\n")).await.unwrap();
    let stale = scratch.change(set("old", "other")).await.unwrap_err();

    assert_eq!(shown, r#"SET edit:text "new \"one\"\n" KEEPTTL"#);
    assert!(
        stale.to_string().contains("changed in the meantime"),
        "{stale}"
    );
    let text: String = scratch.reply(&["GET", "edit:text"]).await;
    let ttl: i64 = scratch.reply(&["TTL", "edit:text"]).await;
    assert_eq!(text, "new \"one\"\n");
    assert!(ttl > 900, "{ttl}");
    scratch.drop().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn edits_a_json_document_and_keeps_its_expiry() {
    let mut scratch = Scratch::new(
        "edit:json",
        "JSON.SET edit:json $ '{\"id\":9007199254740993}'\nEXPIRE edit:json 1000",
    )
    .await;
    let from = "{\n  \"id\": 9007199254740993\n}".to_owned();
    let set = |to: &str| KeyChange::SetText {
        key: "edit:json".to_owned(),
        from: from.clone(),
        to: to.to_owned(),
    };

    let broken = scratch.change(set("{")).await.unwrap_err();
    scratch
        .change(set("{\"id\": 9007199254740993, \"ok\": true}"))
        .await
        .unwrap();

    assert!(broken.to_string().contains("not valid JSON"), "{broken}");
    let text: String = scratch.reply(&["JSON.GET", "edit:json"]).await;
    let ttl: i64 = scratch.reply(&["TTL", "edit:json"]).await;
    assert_eq!(text, r#"{"id":9007199254740993,"ok":true}"#);
    assert!(ttl > 900, "{ttl}");
    scratch.drop().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn edits_the_entries_of_a_list_by_their_place() {
    let mut scratch = Scratch::new("edit:list", "RPUSH edit:list a b a c a").await;

    scratch
        .entries(vec![
            update(&["1", "b"], &["1", "B"]),
            delete(&["2", "a"]),
            delete(&["3", "c"]),
            insert(&["", "last"]),
        ])
        .await
        .unwrap();
    let after: Vec<String> = scratch.reply(&["LRANGE", "edit:list", "0", "-1"]).await;
    let _: i64 = scratch.reply(&["LPUSH", "edit:list", "first"]).await;
    let moved = scratch.entries(vec![delete(&["0", "a"])]).await;
    let length: i64 = scratch.reply(&["LLEN", "edit:list"]).await;

    assert_eq!(after, ["a", "B", "a", "last"]);
    assert!(moved.unwrap_err().to_string().contains("in the meantime"));
    assert_eq!(length, 5);
    scratch.drop().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn edits_the_members_of_a_set() {
    let mut scratch = Scratch::new("edit:set", "SADD edit:set a b c").await;

    scratch
        .entries(vec![update(&["a"], &["A"]), delete(&["b"]), insert(&["d"])])
        .await
        .unwrap();
    let known = scratch.entries(vec![insert(&["c"])]).await.unwrap_err();

    let members: BTreeSet<String> = scratch.reply(&["SMEMBERS", "edit:set"]).await;
    assert_eq!(members, ["A", "c", "d"].map(str::to_owned).into());
    assert_eq!(known.to_string(), "there already is a member c");
    scratch.drop().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn edits_the_fields_of_a_hash_and_keeps_their_expiry() {
    let mut scratch = Scratch::new(
        "edit:hash",
        "HSET edit:hash token abc name Ada old x\nHEXPIRE edit:hash 1000 FIELDS 1 token",
    )
    .await;

    scratch
        .entries(vec![
            update(&["token", "abc"], &["key", "def"]),
            update(&["name", "Ada"], &["name", "Ada L"]),
            delete(&["old", "x"]),
            insert(&["new", ""]),
        ])
        .await
        .unwrap();
    let known = scratch.entries(vec![insert(&["name", "x"])]).await;
    let stale = scratch
        .entries(vec![update(&["name", "Ada"], &["name", "B"])])
        .await;

    let fields: BTreeMap<String, String> = scratch.reply(&["HGETALL", "edit:hash"]).await;
    let ttl: Vec<i64> = scratch
        .reply(&["HTTL", "edit:hash", "FIELDS", "1", "key"])
        .await;
    assert_eq!(
        fields,
        [("key", "def"), ("name", "Ada L"), ("new", "")]
            .map(|(field, value)| (field.to_owned(), value.to_owned()))
            .into()
    );
    assert!(ttl[0] > 900, "{ttl:?}");
    assert_eq!(
        known.unwrap_err().to_string(),
        "there already is a field name"
    );
    assert!(stale.is_err());
    scratch.drop().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn edits_the_members_and_scores_of_a_sorted_set() {
    let mut scratch = Scratch::new("edit:zset", "ZADD edit:zset 1 a 2.5 b 3 c").await;

    scratch
        .entries(vec![
            update(&["a", "1"], &["a", "-inf"]),
            update(&["b", "2.5"], &["B", "2.5"]),
            delete(&["c", "3"]),
            insert(&["d", "4"]),
        ])
        .await
        .unwrap();
    let wrong = scratch.entries(vec![insert(&["e", "many"])]).await;

    let members: Vec<(String, String)> = scratch
        .reply(&["ZRANGE", "edit:zset", "0", "-1", "WITHSCORES"])
        .await;
    assert_eq!(
        members,
        [("a", "-inf"), ("B", "2.5"), ("d", "4")]
            .map(|(member, score)| (member.to_owned(), score.to_owned()))
    );
    assert!(
        wrong
            .unwrap_err()
            .to_string()
            .contains("a score is a number")
    );
    scratch.drop().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn deletes_entries_of_a_stream_and_adds_none() {
    let mut scratch = Scratch::new(
        "edit:stream",
        "XADD edit:stream 1-0 a 1\nXADD edit:stream 2-0 a 2",
    )
    .await;

    scratch.entries(vec![delete(&["1-0", "{}"])]).await.unwrap();
    let added = scratch.entries(vec![insert(&["3-0", "{}"])]).await;

    let length: i64 = scratch.reply(&["XLEN", "edit:stream"]).await;
    assert_eq!(length, 1);
    assert!(added.is_err());
    scratch.drop().await;
}

/// `\xff` on screen can be the byte or the four characters, and an edit must hit the right one.
#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn finds_entries_that_are_not_text_and_does_not_edit_their_bytes() {
    let mut scratch = Scratch::new(
        "edit:bytes",
        "HSET edit:bytes \"\\xff\" byte plain \"\\xfe\"",
    )
    .await;

    let edited = scratch
        .entries(vec![update(&["plain", "\\xfe"], &["plain", "\\xfeA"])])
        .await;
    scratch
        .entries(vec![update(&["plain", "\\xfe"], &["renamed", "\\xfe"])])
        .await
        .unwrap();
    let kept: Vec<u8> = scratch.reply(&["HGET", "edit:bytes", "renamed"]).await;
    let shown = scratch
        .entries(vec![delete(&["\\xff", "byte"])])
        .await
        .unwrap();
    let left: i64 = scratch.reply(&["HLEN", "edit:bytes"]).await;

    assert!(edited.unwrap_err().to_string().contains("not text"));
    assert_eq!(kept, b"\xfe");
    assert_eq!(shown, r#"HDEL edit:bytes "\xff""#);
    assert_eq!(left, 1);
    scratch.drop().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn creates_renames_and_deletes_a_key() {
    let mut scratch = Scratch::new("edit:new key", "").await;
    let _: i64 = scratch.reply(&["DEL", "edit:renamed"]).await;
    let create = KeyChange::Create {
        key: "edit:new key".to_owned(),
        key_kind: KeyKind::Hash,
        values: texts(&["field", "value"]),
        seconds: Some(1000),
    };
    let expire = |seconds| KeyChange::Expire {
        key: "edit:new key".to_owned(),
        seconds,
    };

    let shown = scratch.change(create.clone()).await.unwrap();
    let again = scratch.change(create).await.unwrap_err();
    let ttl: i64 = scratch.reply(&["TTL", "edit:new key"]).await;
    scratch.change(expire(None)).await.unwrap();
    let never: i64 = scratch.reply(&["TTL", "edit:new key"]).await;
    scratch.change(expire(Some(50))).await.unwrap();
    let soon: i64 = scratch.reply(&["TTL", "edit:new key"]).await;
    let rename = |to: &str| KeyChange::Rename {
        key: "edit:new key".to_owned(),
        to: to.to_owned(),
    };
    let same = scratch.change(rename("edit:new key")).await;
    scratch.change(rename("edit:renamed")).await.unwrap();
    let gone = scratch.change(expire(None)).await.unwrap_err();
    scratch
        .change(KeyChange::Delete {
            key: "edit:renamed".to_owned(),
        })
        .await
        .unwrap();
    let left: i64 = scratch
        .reply(&["EXISTS", "edit:new key", "edit:renamed"])
        .await;

    assert_eq!(
        shown,
        "HSET \"edit:new key\" field value\nEXPIRE \"edit:new key\" 1000"
    );
    assert_eq!(again.to_string(), "there already is a key edit:new key");
    assert!(ttl > 900 && never == -1 && (1..=50).contains(&soon));
    assert!(same.is_err());
    assert_eq!(gone, DriverError::UnknownKey("edit:new key".to_owned()));
    assert_eq!(left, 0);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn runs_nothing_but_the_commands_that_were_shown() {
    let mut scratch = Scratch::new("edit:shown", "SET edit:shown a").await;
    let change = KeyChange::Delete {
        key: "edit:shown".to_owned(),
    };

    let result = scratch
        .driver
        .keys()
        .unwrap()
        .change_key(&change, "UNLINK other")
        .await;

    let left: i64 = scratch.reply(&["EXISTS", "edit:shown"]).await;
    assert!(result.is_err());
    assert_eq!(left, 1);
    scratch.drop().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_user_that_may_only_read_cannot_change_a_key() {
    let driver = connect(Engine::Redis, &read_only_user(), &password("dbrew"), None)
        .await
        .unwrap();
    let keys = driver.keys().unwrap();
    let change = KeyChange::Delete {
        key: "shop:tags".to_owned(),
    };

    let shown = keys.key_change_commands(&change).await.unwrap();
    let error = keys.change_key(&change, &shown).await.unwrap_err();

    assert!(error.to_string().starts_with("NOPERM"), "{error}");
    assert_eq!(value("shop:tags").await.kind, KeyKind::Set);
}
