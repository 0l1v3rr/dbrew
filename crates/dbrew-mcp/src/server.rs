use std::net::Ipv4Addr;
use std::sync::Arc;

use axum::extract::{Request, State};
use axum::http::StatusCode;
use axum::http::header::{AUTHORIZATION, WWW_AUTHENTICATE};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use dbrew_store::{Store, hash_token};
use rmcp::handler::server::router::tool::ToolRouter;
use rmcp::handler::server::wrapper::Parameters;
use rmcp::model::{CallToolResult, ContentBlock, ServerCapabilities, ServerConfig};
use rmcp::service::RequestContext;
use rmcp::transport::streamable_http_server::session::local::LocalSessionManager;
use rmcp::transport::streamable_http_server::{StreamableHttpServerConfig, StreamableHttpService};
use rmcp::{RoleServer, ServerHandler, schemars, tool, tool_handler, tool_router};
use serde::Deserialize;
use tokio::net::TcpListener;
use tokio::task::JoinHandle;
use tokio_util::sync::CancellationToken;

use crate::connection_draft::{ConnectionFields, engine_ids};
use crate::tools::Mcp;
use crate::workspace::ProjectFields;

const INSTRUCTIONS: &str = "DBrew gives you the databases the user saved in the DBrew app. \
Call list_connections first: every other tool takes a connection id from it, and its `access` \
says what you may do there (none, schema, read or write). Call describe_schema before you write \
SQL, and write the SQL in the dialect of the connection's engine. On a Redis connection, pass \
Redis commands wherever a tool takes SQL. query runs one read-only \
statement. execute changes data: it needs write access, and on a production connection the user \
approves every call in DBrew, so say what you are about to change before you call it. \
create_database creates a new, empty database on a server and has the same rules. To add a \
connection to a database that already exists, call create_connection: DBrew opens a filled-in form and the user saves it. Look in \
list_connections and list_projects first, so nothing is added twice. Passwords are never shown \
to you: never ask for one, the user types it in DBrew.";

#[derive(Debug, Deserialize, schemars::JsonSchema)]
struct DescribeSchemaParams {
    /// The connection id from list_connections.
    connection: String,
    /// The tables or views to describe, by name ("products") or id ("public.products"). Leave
    /// out to see all of them; a big database then lists only the names.
    tables: Option<Vec<String>>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
struct GetDiagramParams {
    /// The connection id from list_connections.
    connection: String,
    /// The tables to draw, by name ("orders") or id ("public.orders"). Leave out for all of them,
    /// arranged as in the user's own diagram when they have it open.
    tables: Option<Vec<String>>,
    /// Draw only the key columns: smaller tables, for a big database.
    keys_only: Option<bool>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
struct QueryParams {
    /// The connection id from list_connections.
    connection: String,
    /// One statement that only reads, for example a SELECT or an EXPLAIN. For Redis one command,
    /// quoted as in redis-cli.
    sql: String,
    /// The most rows to return: 100 when left out, at most 1000.
    max_rows: Option<u32>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
struct ExecuteParams {
    /// The connection id from list_connections.
    connection: String,
    /// One statement or several. Several run as one transaction: all of them or none. For Redis one
    /// command per line, quoted as in redis-cli; when one fails, the ones before it did run.
    sql: String,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
struct CreateDatabaseParams {
    /// The connection id from list_connections of any database on the server where the new
    /// database is created.
    connection: String,
    /// The name of the new database. No database on the server may have it yet.
    name: String,
    /// The encoding (character set), for example "UTF8" on PostgreSQL or "utf8mb4" on MySQL and
    /// MariaDB. Leave out for the default of the server.
    encoding: Option<String>,
    /// The collation, for example "en_US.utf8" on PostgreSQL or "utf8mb4_unicode_ci" on MySQL and
    /// MariaDB. It must fit the encoding. Leave out for the default.
    collation: Option<String>,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
struct CreateProjectParams {
    /// The name shown in the sidebar. No other project may have it.
    name: String,
    #[serde(flatten)]
    fields: ProjectFields,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
struct UpdateProjectParams {
    /// The project id from list_projects.
    project: String,
    /// The new name.
    name: Option<String>,
    #[serde(flatten)]
    fields: ProjectFields,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
struct CreateConnectionParams {
    #[schemars(extend("enum" = engine_ids()))]
    engine: String,
    #[serde(flatten)]
    fields: ConnectionFields,
}

#[derive(Debug, Deserialize, schemars::JsonSchema)]
struct UpdateConnectionParams {
    /// The connection id from list_connections.
    connection: String,
    #[serde(flatten)]
    fields: ConnectionFields,
    /// Connect directly from now on, without the SSH tunnel.
    #[serde(default)]
    remove_ssh: bool,
}

#[derive(Clone)]
struct Handler {
    mcp: Arc<Mcp>,
    tool_router: ToolRouter<Self>,
}

fn client(context: &RequestContext<RoleServer>) -> Option<String> {
    let info = context.peer.peer_info()?;
    Some(info.client_info.name.clone())
}

#[tool_router]
impl Handler {
    fn new(mcp: Arc<Mcp>) -> Self {
        Self {
            mcp,
            tool_router: Self::tool_router(),
        }
    }

    #[tool(
        description = "Lists the database connections saved in DBrew with their project, engine, environment and the access you have. Start here.",
        annotations(title = "List Connections", read_only_hint = true)
    )]
    async fn list_connections(
        &self,
        context: RequestContext<RoleServer>,
    ) -> Result<String, String> {
        self.mcp
            .list_connections(client(&context).as_deref())
            .await
            .map_err(|error| error.to_string())
    }

    #[tool(
        description = "Shows the tables and views of a connection with their columns, types, primary keys and foreign keys; for Redis the number of keys and how to read them. Needs schema access.",
        annotations(title = "Describe Schema", read_only_hint = true)
    )]
    async fn describe_schema(
        &self,
        Parameters(params): Parameters<DescribeSchemaParams>,
        context: RequestContext<RoleServer>,
    ) -> Result<String, String> {
        self.mcp
            .describe_schema(
                client(&context).as_deref(),
                &params.connection,
                params.tables.as_deref(),
            )
            .await
            .map_err(|error| error.to_string())
    }

    #[tool(
        description = "Draws the ER diagram of a connection: its tables with their columns and keys, and lines for the foreign keys. Returns the image, and the path of a full-size PNG file for the user. Call it when the user asks to see a diagram; for the schema as text call describe_schema. Needs schema access.",
        annotations(title = "Get Diagram", read_only_hint = true)
    )]
    async fn get_diagram(
        &self,
        Parameters(params): Parameters<GetDiagramParams>,
        context: RequestContext<RoleServer>,
    ) -> Result<CallToolResult, String> {
        let diagram = self
            .mcp
            .get_diagram(
                client(&context).as_deref(),
                &params.connection,
                params.tables.as_deref(),
                params.keys_only,
            )
            .await
            .map_err(|error| error.to_string())?;
        Ok(CallToolResult::success(vec![
            ContentBlock::text(diagram.text),
            ContentBlock::image(diagram.image, "image/png"),
        ]))
    }

    #[tool(
        description = "Runs one read-only SQL statement, or one Redis command that only reads, and returns its rows as JSON, every value as text. Anything that writes is refused. Needs read access.",
        annotations(title = "Query", read_only_hint = true)
    )]
    async fn query(
        &self,
        Parameters(params): Parameters<QueryParams>,
        context: RequestContext<RoleServer>,
    ) -> Result<String, String> {
        self.mcp
            .query(
                client(&context).as_deref(),
                &params.connection,
                &params.sql,
                params.max_rows,
            )
            .await
            .map_err(|error| error.to_string())
    }

    #[tool(
        description = "Runs SQL that changes data or the schema, or Redis commands, and returns the rows affected or the reply. Needs write access. On a production connection the user approves the SQL in DBrew first.",
        annotations(title = "Execute", read_only_hint = false, destructive_hint = true)
    )]
    async fn execute(
        &self,
        Parameters(params): Parameters<ExecuteParams>,
        context: RequestContext<RoleServer>,
    ) -> Result<String, String> {
        self.mcp
            .execute(client(&context).as_deref(), &params.connection, &params.sql)
            .await
            .map_err(|error| error.to_string())
    }

    #[tool(
        description = "Creates a new, empty database on the server of a connection (CREATE DATABASE) and adds a connection to it in DBrew. It does not connect to a database that already exists: for that, call create_connection. Returns the connection to use for the new database, with the same login, environment and access as the one you passed. Not for SQLite. Needs write access. On a production connection the user approves the SQL in DBrew first.",
        annotations(
            title = "Create Database",
            read_only_hint = false,
            destructive_hint = false
        )
    )]
    async fn create_database(
        &self,
        Parameters(params): Parameters<CreateDatabaseParams>,
        context: RequestContext<RoleServer>,
    ) -> Result<String, String> {
        self.mcp
            .create_database(
                client(&context).as_deref(),
                &params.connection,
                &params.name,
                params.encoding,
                params.collation,
            )
            .await
            .map_err(|error| error.to_string())
    }

    #[tool(
        description = "Lists the projects in DBrew: the folders that group connections. Call it before create_project.",
        annotations(title = "List Projects", read_only_hint = true)
    )]
    async fn list_projects(&self, context: RequestContext<RoleServer>) -> Result<String, String> {
        self.mcp
            .list_projects(client(&context).as_deref())
            .await
            .map_err(|error| error.to_string())
    }

    #[tool(
        description = "Creates a project, a folder for connections, with an optional icon. Give it an icon when the app has one.",
        annotations(
            title = "Create Project",
            read_only_hint = false,
            destructive_hint = false
        )
    )]
    async fn create_project(
        &self,
        Parameters(params): Parameters<CreateProjectParams>,
        context: RequestContext<RoleServer>,
    ) -> Result<String, String> {
        self.mcp
            .create_project(client(&context).as_deref(), &params.name, params.fields)
            .await
            .map_err(|error| error.to_string())
    }

    #[tool(
        description = "Changes the name, website or icon of a project. What you leave out stays as it is. To move a connection into a project, call update_connection.",
        annotations(title = "Update Project", read_only_hint = false)
    )]
    async fn update_project(
        &self,
        Parameters(params): Parameters<UpdateProjectParams>,
        context: RequestContext<RoleServer>,
    ) -> Result<String, String> {
        self.mcp
            .update_project(
                client(&context).as_deref(),
                &params.project,
                params.name,
                params.fields,
            )
            .await
            .map_err(|error| error.to_string())
    }

    #[tool(
        description = "Adds a connection to a database that already exists; to create a new database, call create_database. Opens the connection form in DBrew with your values, where the user checks them, types the password and saves. Waits up to 5 minutes for that and returns the saved connection: if your call times out, look in list_connections before you try again. The user also sets your access to it.",
        annotations(
            title = "Create Connection",
            read_only_hint = false,
            destructive_hint = false
        )
    )]
    async fn create_connection(
        &self,
        Parameters(params): Parameters<CreateConnectionParams>,
        context: RequestContext<RoleServer>,
    ) -> Result<String, String> {
        self.mcp
            .create_connection(client(&context).as_deref(), &params.engine, params.fields)
            .await
            .map_err(|error| error.to_string())
    }

    #[tool(
        description = "Changes a saved connection, also to move it into or out of a project. What you leave out stays as it is. Opens the form in DBrew with your changes and waits up to 5 minutes for the user to save, like create_connection. Your access and the engine cannot be changed here.",
        annotations(title = "Update Connection", read_only_hint = false)
    )]
    async fn update_connection(
        &self,
        Parameters(params): Parameters<UpdateConnectionParams>,
        context: RequestContext<RoleServer>,
    ) -> Result<String, String> {
        self.mcp
            .update_connection(
                client(&context).as_deref(),
                &params.connection,
                params.fields,
                params.remove_ssh,
            )
            .await
            .map_err(|error| error.to_string())
    }
}

#[tool_handler(router = self.tool_router)]
impl ServerHandler for Handler {
    fn get_info(&self) -> ServerConfig {
        ServerConfig::new(ServerCapabilities::builder().enable_tools().build())
            .with_instructions(INSTRUCTIONS)
    }
}

/// Lets a request through only with the token of this app. The saved hash is read on every
/// request, so a new token works at once.
async fn authorize(State(store): State<Store>, request: Request, next: Next) -> Response {
    let token = request
        .headers()
        .get(AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| {
            value
                .strip_prefix("Bearer ")
                .or_else(|| value.strip_prefix("bearer "))
        });
    let allowed = match token {
        Some(token) => store
            .mcp_token_hash()
            .await
            .is_ok_and(|hash| hash == hash_token(token.trim())),
        None => false,
    };
    if allowed {
        next.run(request).await
    } else {
        (
            StatusCode::UNAUTHORIZED,
            [(WWW_AUTHENTICATE, "Bearer")],
            "Send the token from DBrew, Settings > MCP, as \"Authorization: Bearer <token>\".",
        )
            .into_response()
    }
}

/// A running MCP server. Dropping the handle leaves it running: call `stop`.
pub struct ServerHandle {
    port: u16,
    shutdown: CancellationToken,
    task: JoinHandle<()>,
}

impl ServerHandle {
    pub const fn port(&self) -> u16 {
        self.port
    }

    pub async fn stop(self) {
        self.shutdown.cancel();
        let _ = self.task.await;
    }
}

/// Starts the server on `127.0.0.1:port`, at `/mcp`. Port 0 takes any free port. Requests from a
/// web page (anything with an `Origin`) and from other host names are refused.
pub async fn serve(mcp: Arc<Mcp>, port: u16) -> std::io::Result<ServerHandle> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, port)).await?;
    let port = listener.local_addr()?.port();
    let shutdown = CancellationToken::new();

    let config = StreamableHttpServerConfig::default()
        .enforce_origin_validation()
        .with_cancellation_token(shutdown.clone());
    let store = mcp.store().clone();
    let service: StreamableHttpService<Handler, LocalSessionManager> = StreamableHttpService::new(
        move || Ok(Handler::new(Arc::clone(&mcp))),
        Arc::default(),
        config,
    );
    let router = axum::Router::new()
        .route_service("/mcp", service)
        .layer(middleware::from_fn_with_state(store, authorize));

    let stopped = shutdown.clone();
    let task = tokio::spawn(async move {
        let _ = axum::serve(listener, router)
            .with_graceful_shutdown(stopped.cancelled_owned())
            .await;
    });
    Ok(ServerHandle {
        port,
        shutdown,
        task,
    })
}
