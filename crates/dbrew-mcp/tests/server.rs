//! A real MCP client against the server. The tests marked `ignore` also need the seeded
//! PostgreSQL from `pnpm db:up`: `pnpm test:db`.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;
use std::time::Duration;

use async_trait::async_trait;
use dbrew_core::{
    AiAccess, ConnectionConfig, ConnectionInput, ConnectionSecrets, Endpoint, Engine, Environment,
    FieldValue, McpDrawing, ServerEndpoint,
};
use dbrew_drivers::Sessions;
use dbrew_mcp::{
    AppUi, ApprovalRequest, DiagramRequest, DraftAnswer, DraftRequest, Mcp, McpError, ServerHandle,
    serve,
};
use dbrew_store::{MemorySecrets, Store};
use rmcp::model::CallToolRequestParams;
use rmcp::service::RunningService;
use rmcp::transport::StreamableHttpClientTransport;
use rmcp::transport::streamable_http_client::StreamableHttpClientTransportConfig;
use rmcp::{RoleClient, ServiceExt};
use serde_json::{Value, json};
use tempfile::TempDir;

const INITIALIZE: &str = r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}"#;

struct Answer(bool);

#[async_trait]
impl AppUi for Answer {
    async fn approve(&self, _request: ApprovalRequest) -> bool {
        self.0
    }

    async fn save_connection(&self, _request: DraftRequest) -> DraftAnswer {
        DraftAnswer::Closed
    }

    /// Draws nothing, but says how many tables and keys it was given.
    async fn draw_diagram(&self, request: DiagramRequest) -> Result<McpDrawing, McpError> {
        Ok(McpDrawing {
            image: "cG5n".to_owned(),
            preview: format!(
                "{} schemas, {} keys",
                request.schema.len(),
                request.keys.len()
            ),
            readable: true,
            tables: 2,
        })
    }

    fn workspace_changed(&self) {}
}

struct Server {
    store: Store,
    diagrams: TempDir,
    handle: ServerHandle,
    token: String,
}

impl Server {
    async fn start(approve: bool) -> Self {
        #[expect(deprecated)]
        let _ = rustls::crypto::ring::default_provider().install_default();
        let store = Store::in_memory(Arc::new(MemorySecrets::default()))
            .await
            .unwrap();
        let token = store.mcp_token().await.unwrap();
        let diagrams = tempfile::tempdir().unwrap();
        let mcp = Mcp::new(
            store.clone(),
            Sessions::default(),
            Arc::new(Answer(approve)),
            diagrams.path().to_owned(),
        );
        let handle = serve(Arc::new(mcp), 0).await.unwrap();
        Self {
            store,
            diagrams,
            handle,
            token,
        }
    }

    fn url(&self) -> String {
        format!("http://127.0.0.1:{}/mcp", self.handle.port())
    }

    async fn client(&self) -> RunningService<RoleClient, ()> {
        let config = StreamableHttpClientTransportConfig::with_uri(self.url())
            .auth_header(self.token.clone());
        ().serve(StreamableHttpClientTransport::from_config(config))
            .await
            .unwrap()
    }

    /// The seeded `shop` database of the test PostgreSQL, with its password saved.
    async fn shop(&self, access: AiAccess, environment: Option<Environment>) -> String {
        let input = ConnectionInput {
            project_id: None,
            name: Some("Shop".to_owned()),
            engine: Engine::Postgres,
            environment,
            ai_access: access,
            config: ConnectionConfig {
                endpoint: Endpoint::Server(ServerEndpoint {
                    host: "localhost".to_owned(),
                    port: 54320,
                    ssh: None,
                }),
                auth_method: Some("password".to_owned()),
                values: BTreeMap::from([
                    ("database".to_owned(), FieldValue::Text("shop".to_owned())),
                    ("user".to_owned(), FieldValue::Text("dbrew".to_owned())),
                ]),
                saved_secrets: BTreeSet::from(["password".to_owned()]),
            },
        };
        let secrets = ConnectionSecrets([("password".to_owned(), "dbrew".to_owned())].into());
        self.store
            .create_connection(&input, &secrets)
            .await
            .unwrap()
            .id
    }

    /// Posts an `initialize` the way any HTTP client could, and gives the status back.
    async fn post(&self, token: Option<&str>, origin: Option<&str>) -> u16 {
        let mut request = reqwest::Client::new()
            .post(self.url())
            .header("content-type", "application/json")
            .header("accept", "application/json, text/event-stream")
            .body(INITIALIZE);
        if let Some(token) = token {
            request = request.header("authorization", format!("Bearer {token}"));
        }
        if let Some(origin) = origin {
            request = request.header("origin", origin);
        }
        request.send().await.unwrap().status().as_u16()
    }
}

/// Calls a tool and gives back whether it failed, and its text.
async fn call(
    client: &RunningService<RoleClient, ()>,
    tool: &'static str,
    arguments: Value,
) -> (bool, String) {
    let arguments = arguments.as_object().cloned().unwrap();
    let result = client
        .call_tool(CallToolRequestParams::new(tool).with_arguments(arguments))
        .await
        .unwrap();
    let text = result
        .content
        .first()
        .and_then(|content| content.as_text())
        .map(|text| text.text.clone())
        .unwrap_or_default();
    (result.is_error == Some(true), text)
}

#[tokio::test]
async fn refuses_a_request_without_the_token() {
    let server = Server::start(true).await;

    let status = server.post(None, None).await;

    assert_eq!(status, 401);
}

#[tokio::test]
async fn refuses_a_token_that_was_replaced() {
    let server = Server::start(true).await;
    server.store.new_mcp_token().await.unwrap();

    let status = server.post(Some(&server.token), None).await;

    assert_eq!(status, 401);
}

#[tokio::test]
async fn takes_a_request_with_the_token() {
    let server = Server::start(true).await;

    let status = server.post(Some(&server.token), None).await;

    assert_eq!(status, 200);
}

#[tokio::test]
async fn refuses_a_request_from_a_web_page_even_with_the_token() {
    let server = Server::start(true).await;

    let status = server
        .post(Some(&server.token), Some("https://example.com"))
        .await;

    assert_eq!(status, 403);
}

#[tokio::test]
async fn stops_listening_when_it_is_stopped() {
    let server = Server::start(true).await;
    let url = server.url();

    server.handle.stop().await;

    let answer = reqwest::Client::new()
        .post(url)
        .body(INITIALIZE)
        .send()
        .await;
    assert!(answer.is_err());
}

#[tokio::test]
async fn offers_its_tools_to_a_client() {
    let server = Server::start(true).await;
    let client = server.client().await;

    let tools = client.list_all_tools().await.unwrap();

    let mut names: Vec<&str> = tools.iter().map(|tool| tool.name.as_ref()).collect();
    names.sort_unstable();
    assert_eq!(
        names,
        [
            "create_connection",
            "create_database",
            "create_project",
            "describe_schema",
            "execute",
            "get_diagram",
            "list_connections",
            "list_projects",
            "query",
            "update_connection",
            "update_project",
        ]
    );
}

#[tokio::test]
async fn tells_a_client_the_engines_and_settings_but_takes_no_password() {
    let server = Server::start(true).await;
    let client = server.client().await;

    let tools = client.list_all_tools().await.unwrap();

    let tool = tools
        .iter()
        .find(|tool| tool.name == "create_connection")
        .unwrap();
    let fields = &tool.input_schema["properties"];
    assert_eq!(
        fields["engine"]["enum"],
        json!(["postgres", "mysql", "mariadb", "sqlite", "redis"])
    );
    assert!(
        fields["settings"]["description"]
            .as_str()
            .is_some_and(|text| text.contains("postgres: database, user;")),
        "{fields}"
    );
    assert_eq!(fields.get("password"), None);
}

#[tokio::test]
async fn a_client_creates_a_project_and_finds_it_again() {
    let server = Server::start(true).await;
    let client = server.client().await;

    let (failed, created) = call(&client, "create_project", json!({ "name": "Webshop" })).await;

    let (_, listed) = call(&client, "list_projects", json!({})).await;
    let created: Value = serde_json::from_str(&created).unwrap();
    let listed: Value = serde_json::from_str(&listed).unwrap();
    assert_eq!((failed, listed), (false, json!([created])));
}

#[tokio::test]
async fn a_client_hears_that_the_user_did_not_save_the_connection() {
    let server = Server::start(true).await;
    let client = server.client().await;

    let (failed, text) = call(
        &client,
        "create_connection",
        json!({
            "engine": "postgres",
            "host": "db.internal",
            "port": 5432,
            "settings": { "database": "shop", "user": "app" },
            "ssh": { "host": "bastion.internal", "user": "deploy", "auth": "agent" }
        }),
    )
    .await;

    assert!(failed && text.contains("closed the form"), "{text}");
}

#[tokio::test]
async fn a_client_sees_the_saved_connections() {
    let server = Server::start(true).await;
    let id = server.shop(AiAccess::Read, None).await;
    let client = server.client().await;

    let (failed, text) = call(&client, "list_connections", json!({})).await;

    let listed: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(
        (failed, &listed[0]["id"], &listed[0]["access"]),
        (false, &json!(id), &json!("read"))
    );
}

#[tokio::test]
async fn a_refused_call_comes_back_as_an_error_the_ai_can_read() {
    let server = Server::start(true).await;
    let id = server.shop(AiAccess::None, None).await;
    let client = server.client().await;

    let (failed, text) = call(
        &client,
        "query",
        json!({ "connection": id, "sql": "SELECT 1" }),
    )
    .await;

    assert!(
        failed && text.starts_with("AI access to Shop is \"none\""),
        "{text}"
    );
}

#[tokio::test]
async fn logs_the_name_the_client_gave_itself() {
    let server = Server::start(true).await;
    let client = server.client().await;

    call(&client, "list_connections", json!({})).await;

    let log = server.store.mcp_log(1).await.unwrap();
    assert!(
        log[0]
            .client
            .as_deref()
            .is_some_and(|name| !name.is_empty())
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_rows_from_the_database() {
    let server = Server::start(true).await;
    let id = server.shop(AiAccess::Read, None).await;
    let client = server.client().await;

    let (failed, text) = call(
        &client,
        "query",
        json!({ "connection": id, "sql": "SELECT 1 AS one, NULL AS nothing" }),
    )
    .await;

    let result: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(
        (failed, result),
        (
            false,
            json!({ "columns": ["one", "nothing"], "rows": [["1", null]], "rowCount": 1 })
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn reads_redis_with_commands_and_refuses_a_write() {
    let server = Server::start(false).await;
    let input = ConnectionInput {
        project_id: None,
        name: None,
        engine: Engine::Redis,
        environment: Some(Environment::Production),
        ai_access: AiAccess::Write,
        config: ConnectionConfig {
            endpoint: Endpoint::Server(ServerEndpoint {
                host: "localhost".to_owned(),
                port: 63790,
                ssh: None,
            }),
            auth_method: Some("password".to_owned()),
            values: BTreeMap::new(),
            saved_secrets: BTreeSet::from(["password".to_owned()]),
        },
    };
    let connection = server
        .store
        .create_connection(&input, &ConnectionSecrets::default())
        .await
        .unwrap();
    let client = server.client().await;
    let run = async |tool, sql: &str| {
        let arguments = json!({ "connection": connection.id, "sql": sql });
        call(&client, tool, arguments).await
    };

    let schema = json!({ "connection": connection.id });
    let (_, described) = call(&client, "describe_schema", schema).await;
    let (_, read) = run("query", "GET shop:string:counter").await;
    let (refused, reason) = run("query", "SET shop:string:counter 1").await;
    let (denied, answer) = run("execute", "SET shop:string:counter 1").await;

    assert!(
        described.contains("Database 0") && described.contains("SCAN"),
        "{described}"
    );
    assert_eq!(
        serde_json::from_str::<Value>(&read).unwrap(),
        json!({ "columns": ["Reply"], "rows": [["42"]], "rowCount": 1 })
    );
    assert!(refused && reason.contains("only reads"), "{reason}");
    assert!(denied && answer.contains("did not approve"), "{answer}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn returns_no_more_rows_than_the_client_asked_for() {
    let server = Server::start(true).await;
    let id = server.shop(AiAccess::Read, None).await;
    let client = server.client().await;

    let (_, text) = call(
        &client,
        "query",
        json!({ "connection": id, "sql": "SELECT generate_series(1, 50)", "max_rows": 3 }),
    )
    .await;

    let result: Value = serde_json::from_str(&text).unwrap();
    assert_eq!(result["rowCount"], json!(3));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn query_cannot_change_the_database_even_with_write_access() {
    let server = Server::start(true).await;
    let id = server.shop(AiAccess::Write, None).await;
    let client = server.client().await;

    let (failed, text) = call(
        &client,
        "query",
        json!({ "connection": id, "sql": "DELETE FROM categories" }),
    )
    .await;

    assert!(failed && text.contains("read-only transaction"), "{text}");
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn execute_changes_rows_and_reports_how_many() {
    let server = Server::start(true).await;
    let id = server.shop(AiAccess::Write, None).await;
    let client = server.client().await;

    let (failed, text) = call(
        &client,
        "execute",
        json!({
            "connection": id,
            "sql": "INSERT INTO tags (name) VALUES ('mcp-test'); DELETE FROM tags WHERE name = 'mcp-test'"
        }),
    )
    .await;

    let result: Value = serde_json::from_str(&text).unwrap();
    assert_eq!((failed, result), (false, json!({ "rowsAffected": 2 })));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_change_on_production_that_is_not_approved_changes_nothing() {
    let server = Server::start(false).await;
    let id = server
        .shop(AiAccess::Write, Some(Environment::Production))
        .await;
    let client = server.client().await;

    let (failed, text) = call(
        &client,
        "execute",
        json!({ "connection": id, "sql": "INSERT INTO tags (name) VALUES ('mcp-denied')" }),
    )
    .await;

    let (_, count) = call(
        &client,
        "query",
        json!({ "connection": id, "sql": "SELECT count(*) FROM tags WHERE name = 'mcp-denied'" }),
    )
    .await;
    let count: Value = serde_json::from_str(&count).unwrap();
    assert!(failed && text.contains("did not approve"), "{text}");
    assert_eq!(count["rows"], json!([["0"]]));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn an_approved_change_on_production_runs() {
    let server = Server::start(true).await;
    let id = server
        .shop(AiAccess::Write, Some(Environment::Production))
        .await;
    let client = server.client().await;

    let (failed, text) = call(
        &client,
        "execute",
        json!({ "connection": id, "sql": "UPDATE tags SET name = name WHERE false" }),
    )
    .await;

    assert_eq!((failed, text.as_str()), (false, r#"{"rowsAffected":0}"#));
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn describes_a_table_with_the_tables_it_points_to() {
    let server = Server::start(true).await;
    let id = server.shop(AiAccess::Schema, None).await;
    let client = server.client().await;

    let (failed, text) = call(
        &client,
        "describe_schema",
        json!({ "connection": id, "tables": ["public.products"] }),
    )
    .await;

    assert!(
        !failed
            && text.starts_with("public.products (table)\n  id bigint, primary key\n")
            && text.contains("  category_id integer, references public.categories (id)\n"),
        "{text}"
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn gives_back_a_diagram_as_an_image_and_as_a_file() {
    let server = Server::start(true).await;
    let id = server.shop(AiAccess::Schema, None).await;
    let client = server.client().await;
    let arguments = json!({ "connection": id, "tables": ["public.products", "categories"] });

    let result = client
        .call_tool(
            CallToolRequestParams::new("get_diagram")
                .with_arguments(arguments.as_object().cloned().unwrap()),
        )
        .await
        .unwrap();

    let text = &result.content[0].as_text().unwrap().text;
    let image = result.content[1].as_image().unwrap();
    let files: Vec<_> = std::fs::read_dir(server.diagrams.path())
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .collect();
    assert!(text.starts_with("Diagram of Shop: 2 tables. "), "{text}");
    assert!(text.contains(files[0].to_str().unwrap()), "{text}");
    assert_eq!(std::fs::read(&files[0]).unwrap(), b"png");
    assert_eq!(image.mime_type, "image/png");
    assert!(image.data.starts_with("1 schemas, "), "{}", image.data);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn logs_the_statement_and_what_came_of_it() {
    let server = Server::start(true).await;
    let id = server.shop(AiAccess::Read, None).await;
    let client = server.client().await;

    call(
        &client,
        "query",
        json!({ "connection": id, "sql": "SELECT generate_series(1, 2)" }),
    )
    .await;

    let call = server.store.mcp_log(1).await.unwrap().remove(0);
    assert_eq!(
        (
            call.connection.as_deref(),
            call.statement.as_deref(),
            call.ok,
            call.outcome.as_str()
        ),
        (
            Some("Shop"),
            Some("SELECT generate_series(1, 2)"),
            true,
            "2 rows"
        )
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_call_the_client_gave_up_on_still_finishes_and_is_logged() {
    let server = Server::start(true).await;
    let id = server.shop(AiAccess::Read, None).await;
    let mcp = Mcp::new(
        server.store.clone(),
        Sessions::default(),
        Arc::new(Answer(true)),
        server.diagrams.path().to_owned(),
    );
    let slow = mcp.query(None, &id, "SELECT pg_sleep(0.5)", None);

    let gave_up = tokio::time::timeout(Duration::from_millis(50), slow).await;

    let mut log = Vec::new();
    for _ in 0..50 {
        log = server.store.mcp_log(1).await.unwrap();
        if !log.is_empty() {
            break;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    assert!(gave_up.is_err());
    assert_eq!(
        log.iter()
            .map(|call| (call.tool.as_str(), call.outcome.as_str()))
            .collect::<Vec<_>>(),
        [("query", "1 row")]
    );
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn creates_a_database_and_gives_back_a_connection_that_works() {
    let server = Server::start(true).await;
    let id = server
        .shop(AiAccess::Write, Some(Environment::Production))
        .await;
    let client = server.client().await;
    let drop = json!({
        "connection": id,
        "sql": "DROP DATABASE IF EXISTS mcp_created WITH (FORCE)"
    });
    call(&client, "execute", drop.clone()).await;

    let (failed, text) = call(
        &client,
        "create_database",
        json!({ "connection": id, "name": "mcp_created", "encoding": "UTF8", "collation": "C" }),
    )
    .await;

    let created: Value = serde_json::from_str(&text).unwrap();
    let (_, rows) = call(
        &client,
        "query",
        json!({
            "connection": created["connection"]["id"],
            "sql": "SELECT current_database(), datcollate FROM pg_database WHERE datname = current_database()"
        }),
    )
    .await;
    let again = call(
        &client,
        "create_database",
        json!({ "connection": id, "name": "mcp_created" }),
    )
    .await;
    call(&client, "execute", drop).await;
    let rows: Value = serde_json::from_str(&rows).unwrap();
    assert!(!failed, "{text}");
    assert_ne!(created["connection"]["id"], json!(id));
    assert_eq!(rows["rows"], json!([["mcp_created", "C"]]));
    assert!(again.0 && again.1.contains("already exists"), "{}", again.1);
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn a_database_on_production_that_is_not_approved_is_not_created() {
    let server = Server::start(false).await;
    let id = server
        .shop(AiAccess::Write, Some(Environment::Production))
        .await;
    let client = server.client().await;

    let (failed, text) = call(
        &client,
        "create_database",
        json!({ "connection": id, "name": "mcp_denied" }),
    )
    .await;

    let (_, count) = call(
        &client,
        "query",
        json!({ "connection": id, "sql": "SELECT count(*) FROM pg_database WHERE datname = 'mcp_denied'" }),
    )
    .await;
    let count: Value = serde_json::from_str(&count).unwrap();
    assert!(failed && text.contains("did not approve"), "{text}");
    assert_eq!(count["rows"], json!([["0"]]));
    assert_eq!(server.store.list_connections().await.unwrap().len(), 1);
}
