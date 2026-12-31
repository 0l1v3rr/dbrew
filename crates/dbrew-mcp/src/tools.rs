use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};

use async_trait::async_trait;
use dbrew_core::{
    AiAccess, Connection, ConnectionConfig, ConnectionInput, ConnectionSecrets, Endpoint, Engine,
    Environment, FaviconError, ForeignKey, IconFileError, InvalidConnection, McpCall, McpDrawing,
    McpFieldChange, Project, QueryLanguage, QueryResult, SchemaNode, StructureChange, TableDetails,
};
use dbrew_drivers::{Driver, DriverError, Sessions};
use dbrew_store::{Store, StoreError};
use serde_json::{Value, json};
use tokio::sync::Mutex;

use crate::diagram::{count_tables, diagram_text, pick_tables, save_image};
use crate::result_text::{DEFAULT_ROWS, MAX_ROWS, result_text};
use crate::schema_text::{keys_text, schema_text};

/// A statement of an AI client that runs longer than this is stopped.
pub const QUERY_TIMEOUT: Duration = Duration::from_secs(60);
const CREATE_DATABASE: &str = "create_database";
const STOP_TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Debug, thiserror::Error)]
pub enum McpError {
    #[error("there is no connection with the id {0:?}: call list_connections for the ids")]
    UnknownConnection(String),
    #[error(
        "AI access to {connection} is \"{granted}\" and this needs \"{needed}\": the user can change it in DBrew, under Settings > MCP"
    )]
    Forbidden {
        connection: String,
        granted: &'static str,
        needed: &'static str,
    },
    #[error("the user did not approve this change in DBrew, so nothing was run")]
    NotApproved,
    #[error(
        "{0} asks for a password that is not saved: ask the user to open the connection in DBrew, then try again"
    )]
    SecretsNeeded(String),
    #[error(
        "the SSH server of {0} is not trusted yet: ask the user to open the connection in DBrew, then try again"
    )]
    HostKeyNeeded(String),
    #[error("no answer after {} seconds, so the statement was stopped", QUERY_TIMEOUT.as_secs())]
    Timeout,
    #[error("the call did not finish")]
    Interrupted,
    #[error("there is no project with the id {0:?}: call list_projects for the ids")]
    UnknownProject(String),
    #[error(
        "there is already a project named {name:?} with the id {id:?}: use that one, or pick another name"
    )]
    ProjectExists { name: String, id: String },
    #[error("the project has no website to take the icon from: pass `website` too")]
    NoWebsite,
    #[error("DBrew has no engine {0:?}")]
    UnknownEngine(String),
    #[error("nothing to change: the connection already has these settings")]
    NothingToChange,
    #[error("the user closed the form without saving, so nothing was changed")]
    NotSaved,
    #[error(
        "the user has not saved the connection yet, and the form may still be open in DBrew: ask them, and check list_connections before you try again"
    )]
    NotSavedYet,
    #[error(
        "the database {name} was created, but its connection could not be added to DBrew: {source}"
    )]
    NoDatabaseConnection { name: String, source: StoreError },
    #[error("no table is named {0:?}: call describe_schema for the names")]
    UnknownTable(String),
    #[error("the database has no tables to draw")]
    NothingToDraw,
    #[error(
        "DBrew did not draw the diagram in time: ask the user to bring its window to the front, then try again"
    )]
    DrawingTimeout,
    #[error("DBrew could not draw the diagram")]
    NotDrawn,
    #[error("could not save the diagram: {0}")]
    SaveDiagram(#[source] std::io::Error),
    #[error(transparent)]
    Favicon(#[from] FaviconError),
    #[error(transparent)]
    IconFile(#[from] IconFileError),
    #[error(transparent)]
    InvalidConnection(#[from] InvalidConnection),
    #[error(transparent)]
    Store(#[from] StoreError),
    #[error(transparent)]
    Driver(#[from] DriverError),
}

/// A change an AI client wants to make on a production connection.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ApprovalRequest {
    pub connection_id: String,
    pub connection: String,
    pub client: Option<String>,
    pub sql: String,
}

/// A connection an AI client filled in, for the user to complete and save.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DraftRequest {
    pub client: Option<String>,
    /// The saved connection this changes, or `None` for a new one.
    pub connection_id: Option<String>,
    pub connection: ConnectionInput,
    pub changes: Vec<McpFieldChange>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DraftAnswer {
    /// Saved, with this id.
    Saved(String),
    Closed,
    NoAnswer,
}

#[derive(Debug, Clone, PartialEq)]
pub struct DiagramRequest {
    pub connection_id: String,
    pub schema: Vec<SchemaNode>,
    pub keys: Vec<ForeignKey>,
    pub details: Vec<TableDetails>,
    pub all_tables: bool,
    pub keys_only: Option<bool>,
}

/// What `get_diagram` gives back.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Diagram {
    pub text: String,
    /// A PNG image as base64.
    pub image: String,
}

/// The app around the tools, with the user in front of it.
#[async_trait]
pub trait AppUi: Send + Sync {
    /// Asks whether a change may run.
    async fn approve(&self, request: ApprovalRequest) -> bool;
    /// Opens the connection form with the draft and waits for what the user does with it.
    async fn save_connection(&self, request: DraftRequest) -> DraftAnswer;
    async fn draw_diagram(&self, request: DiagramRequest) -> Result<McpDrawing, McpError>;
    fn workspace_changed(&self);
}

struct Opened {
    engine: Engine,
    config: ConnectionConfig,
    driver: Arc<dyn Driver>,
}

enum Request {
    Describe {
        tables: Option<Vec<String>>,
    },
    Diagram {
        tables: Option<Vec<String>>,
        keys_only: Option<bool>,
    },
    Query {
        sql: String,
        max_rows: Option<u32>,
    },
    Execute {
        sql: String,
    },
    CreateDatabase {
        name: String,
        sql: String,
    },
}

impl Request {
    const fn tool(&self) -> &'static str {
        match self {
            Request::Describe { .. } => "describe_schema",
            Request::Diagram { .. } => "get_diagram",
            Request::Query { .. } => "query",
            Request::Execute { .. } => "execute",
            Request::CreateDatabase { .. } => CREATE_DATABASE,
        }
    }

    const fn needs(&self) -> AiAccess {
        match self {
            Request::Describe { .. } | Request::Diagram { .. } => AiAccess::Schema,
            Request::Query { .. } => AiAccess::Read,
            Request::Execute { .. } | Request::CreateDatabase { .. } => AiAccess::Write,
        }
    }

    fn statement(&self) -> Option<String> {
        match self {
            Request::Describe { tables } | Request::Diagram { tables, .. } => {
                tables.as_ref().map(|tables| tables.join(", "))
            }
            Request::Query { sql, .. }
            | Request::Execute { sql }
            | Request::CreateDatabase { sql, .. } => Some(sql.clone()),
        }
    }
}

/// What a tool gives back: the text for the AI client and a short line for the activity log.
pub(crate) struct Done {
    pub(crate) text: String,
    pub(crate) summary: String,
    pub(crate) image: Option<String>,
}

pub(crate) fn count(number: usize, one: &str, many: &str) -> String {
    format!("{number} {}", if number == 1 { one } else { many })
}

fn allow(connection: &Connection, needed: AiAccess) -> Result<(), McpError> {
    if connection.ai_access >= needed {
        return Ok(());
    }
    Err(McpError::Forbidden {
        connection: connection.label().to_owned(),
        granted: connection.ai_access.as_str(),
        needed: needed.as_str(),
    })
}

pub(crate) fn connection_json(connection: &Connection, projects: &[Project]) -> Value {
    let project = projects
        .iter()
        .find(|project| Some(&project.id) == connection.project_id.as_ref())
        .map(|project| project.name.as_str());
    let place = match &connection.config.endpoint {
        Endpoint::Server(server) => format!("{}:{}", server.host, server.port),
        Endpoint::File(file) => file.path.clone(),
    };
    json!({
        "id": connection.id,
        "name": connection.label(),
        "project": project,
        "engine": connection.engine.spec().label,
        "environment": connection.environment.map(Environment::as_str),
        "access": connection.ai_access.as_str(),
        "address": place,
        "database": connection.config.text("database"),
    })
}

/// The tools of the MCP server, without the protocol around them. A clone shares everything.
#[derive(Clone)]
pub struct Mcp {
    store: Store,
    app_sessions: Sessions,
    ui: Arc<dyn AppUi>,
    /// Where the images of diagrams go.
    diagrams: PathBuf,
    opened: Arc<Mutex<HashMap<String, Opened>>>,
    runs: Arc<AtomicU64>,
}

impl Mcp {
    /// `app_sessions` are the connections open in the app: a tool uses one of those when there
    /// is one, and otherwise opens the connection itself.
    pub fn new(
        store: Store,
        app_sessions: Sessions,
        ui: Arc<dyn AppUi>,
        diagrams: PathBuf,
    ) -> Self {
        Self {
            store,
            app_sessions,
            ui,
            diagrams,
            opened: Arc::default(),
            runs: Arc::default(),
        }
    }

    pub(crate) const fn store(&self) -> &Store {
        &self.store
    }

    pub(crate) fn ui(&self) -> &dyn AppUi {
        &*self.ui
    }

    /// Closes what the server opened for this connection, for one that was deleted.
    pub async fn close(&self, id: &str) {
        let closed = self.opened.lock().await.remove(id);
        if let Some(closed) = closed {
            closed.driver.close().await;
        }
    }

    pub async fn list_connections(&self, client: Option<&str>) -> Result<String, McpError> {
        let started = Instant::now();
        let result = self.connections().await;
        self.record(client, "list_connections", None, None, started, result)
            .await
    }

    pub async fn describe_schema(
        &self,
        client: Option<&str>,
        connection_id: &str,
        tables: Option<&[String]>,
    ) -> Result<String, McpError> {
        let tables = tables.map(<[String]>::to_vec);
        self.on_connection(client, connection_id, Request::Describe { tables })
            .await
            .map(|done| done.text)
    }

    pub async fn get_diagram(
        &self,
        client: Option<&str>,
        connection_id: &str,
        tables: Option<&[String]>,
        keys_only: Option<bool>,
    ) -> Result<Diagram, McpError> {
        let tables = tables.map(<[String]>::to_vec);
        let done = self
            .on_connection(
                client,
                connection_id,
                Request::Diagram { tables, keys_only },
            )
            .await?;
        Ok(Diagram {
            text: done.text,
            image: done.image.ok_or(McpError::NotDrawn)?,
        })
    }

    pub async fn query(
        &self,
        client: Option<&str>,
        connection_id: &str,
        sql: &str,
        max_rows: Option<u32>,
    ) -> Result<String, McpError> {
        let sql = sql.to_owned();
        self.on_connection(client, connection_id, Request::Query { sql, max_rows })
            .await
            .map(|done| done.text)
    }

    pub async fn execute(
        &self,
        client: Option<&str>,
        connection_id: &str,
        sql: &str,
    ) -> Result<String, McpError> {
        let sql = sql.to_owned();
        self.on_connection(client, connection_id, Request::Execute { sql })
            .await
            .map(|done| done.text)
    }

    /// Creates a new database on the server of a connection, and a connection to it.
    pub async fn create_database(
        &self,
        client: Option<&str>,
        connection_id: &str,
        name: &str,
        encoding: Option<String>,
        collation: Option<String>,
    ) -> Result<String, McpError> {
        let started = Instant::now();
        let change = StructureChange::CreateDatabase {
            name: name.to_owned(),
            encoding,
            collation,
        };
        // The user approves the SQL, and only the driver can write it.
        let (connection, sql) = match self.connection(connection_id).await {
            Ok(connection) => {
                let sql = self.change_sql(&connection, &change).await;
                (Some(connection), sql)
            }
            Err(error) => (None, Err(error)),
        };
        match sql {
            Ok(sql) => {
                let name = name.to_owned();
                self.on_connection(client, connection_id, Request::CreateDatabase { name, sql })
                    .await
                    .map(|done| done.text)
            }
            Err(error) => {
                self.record(
                    client,
                    CREATE_DATABASE,
                    connection.as_ref(),
                    Some(name.to_owned()),
                    started,
                    Err(error),
                )
                .await
            }
        }
    }

    async fn change_sql(
        &self,
        connection: &Connection,
        change: &StructureChange,
    ) -> Result<String, McpError> {
        allow(connection, AiAccess::Write)?;
        let driver = self.driver(connection).await?;
        Ok(driver.sql()?.structure_sql(change).await?)
    }

    async fn connections(&self) -> Result<Done, McpError> {
        let projects = self.store.list_projects().await?;
        let connections = self.store.list_connections().await?;
        let listed: Vec<_> = connections
            .iter()
            .map(|connection| connection_json(connection, &projects))
            .collect();
        Ok(Done {
            summary: count(listed.len(), "connection", "connections"),
            text: Value::Array(listed).to_string(),
            image: None,
        })
    }

    pub(crate) async fn connection(&self, id: &str) -> Result<Connection, McpError> {
        self.store
            .connection(id)
            .await
            .map_err(|error| match error {
                StoreError::ConnectionNotFound(id) => McpError::UnknownConnection(id),
                other => other.into(),
            })
    }

    /// Checks the access first, then asks for approval, and only then touches the database.
    async fn on_connection(
        &self,
        client: Option<&str>,
        connection_id: &str,
        request: Request,
    ) -> Result<Done, McpError> {
        let started = Instant::now();
        let tool = request.tool();
        let statement = request.statement();
        let connection = match self.connection(connection_id).await {
            Ok(connection) => connection,
            Err(error) => {
                return self
                    .log(client, tool, None, statement, started, Err(error))
                    .await;
            }
        };
        if let Err(error) = self.permit(client, &connection, &request).await {
            return self
                .log(
                    client,
                    tool,
                    Some(&connection),
                    statement,
                    started,
                    Err(error),
                )
                .await;
        }

        // The database work and its log entry run in a task of their own: a client that goes
        // away in the middle leaves neither a half-read connection nor a change that is not in
        // the activity log.
        let mcp = self.clone();
        let client = client.map(str::to_owned);
        tokio::spawn(async move {
            let result = mcp.perform(&connection, request).await;
            mcp.log(
                client.as_deref(),
                tool,
                Some(&connection),
                statement,
                started,
                result,
            )
            .await
        })
        .await
        .map_err(|_| McpError::Interrupted)?
    }

    /// Waits here, not in the task of the database work: a client that goes away takes its
    /// question to the user with it.
    async fn permit(
        &self,
        client: Option<&str>,
        connection: &Connection,
        request: &Request,
    ) -> Result<(), McpError> {
        allow(connection, request.needs())?;
        if let Request::Execute { sql } | Request::CreateDatabase { sql, .. } = request
            && connection.environment == Some(Environment::Production)
        {
            let request = ApprovalRequest {
                connection_id: connection.id.clone(),
                connection: connection.label().to_owned(),
                client: client.map(str::to_owned),
                sql: sql.clone(),
            };
            if !self.ui.approve(request).await {
                return Err(McpError::NotApproved);
            }
        }
        Ok(())
    }

    async fn perform(&self, connection: &Connection, request: Request) -> Result<Done, McpError> {
        let driver = self.driver(connection).await?;
        match request {
            Request::Describe { tables } => {
                let schema = driver.schema().await?;
                if connection.engine.spec().language == QueryLanguage::Redis {
                    return Ok(Done {
                        summary: "keys".to_owned(),
                        text: keys_text(&schema),
                        image: None,
                    });
                }
                let keys = driver.sql()?.foreign_keys().await?;
                let described = schema_text(&schema, &keys, tables.as_deref());
                Ok(Done {
                    summary: count(described.tables, "table", "tables"),
                    text: described.text,
                    image: None,
                })
            }
            Request::Diagram { tables, keys_only } => {
                let schema = pick_tables(driver.schema().await?, tables.as_deref())?;
                let total = count_tables(&schema);
                let drawing = self
                    .ui
                    .draw_diagram(DiagramRequest {
                        connection_id: connection.id.clone(),
                        schema,
                        keys: driver.sql()?.foreign_keys().await?,
                        details: driver.sql()?.table_details().await?,
                        all_tables: tables.is_none(),
                        keys_only,
                    })
                    .await?;
                let folder = self.diagrams.clone();
                let label = connection.label().to_owned();
                tokio::task::spawn_blocking(move || {
                    let file =
                        save_image(&folder, &label, &drawing).map_err(McpError::SaveDiagram)?;
                    let drawn = usize::try_from(drawing.tables).unwrap_or(total);
                    Ok(Done {
                        summary: count(drawn, "table", "tables"),
                        text: diagram_text(&label, &drawing, total, &file),
                        image: Some(drawing.preview),
                    })
                })
                .await
                .map_err(|_| McpError::Interrupted)?
            }
            Request::Query { sql, max_rows } => {
                let result = self.run(&*driver, &sql, true).await?;
                let max_rows = max_rows
                    .and_then(|rows| usize::try_from(rows).ok())
                    .map_or(DEFAULT_ROWS, |rows| rows.clamp(1, MAX_ROWS));
                let shown = result_text(&result, max_rows, false);
                let rows = count(shown.rows, "row", "rows");
                Ok(Done {
                    summary: if shown.cut {
                        format!("first {rows}")
                    } else {
                        rows
                    },
                    text: shown.text,
                    image: None,
                })
            }
            Request::Execute { sql } => {
                let result = self.run(&*driver, &sql, false).await?;
                let affected = usize::try_from(result.rows_affected).unwrap_or(usize::MAX);
                Ok(Done {
                    summary: format!("{} affected", count(affected, "row", "rows")),
                    text: result_text(&result, DEFAULT_ROWS, true).text,
                    image: None,
                })
            }
            Request::CreateDatabase { name, sql } => {
                let shown = driver.sql()?.database_options().await?.shows_every_database;
                self.run(&*driver, &sql, false).await?;
                let connection = if shown {
                    connection.clone()
                } else {
                    let added = self
                        .store
                        .add_database_connection(&connection.id, &name)
                        .await
                        .map_err(|source| McpError::NoDatabaseConnection {
                            name: name.clone(),
                            source,
                        })?;
                    self.ui.workspace_changed();
                    added
                };
                let projects = self.store.list_projects().await?;
                Ok(Done {
                    summary: format!("created {name}"),
                    text: json!({
                        "created": name,
                        "connection": connection_json(&connection, &projects),
                    })
                    .to_string(),
                    image: None,
                })
            }
        }
    }

    /// The driver of the connection: the one the app has open, or one the server opens itself
    /// and keeps. It opens only what needs no question to the user.
    async fn driver(&self, connection: &Connection) -> Result<Arc<dyn Driver>, McpError> {
        if let Ok(driver) = self.app_sessions.driver(&connection.id).await {
            return Ok(driver);
        }
        let mut opened = self.opened.lock().await;
        if let Some(kept) = opened.get(&connection.id)
            && kept.engine == connection.engine
            && kept.config == connection.config
        {
            return Ok(Arc::clone(&kept.driver));
        }
        if let Some(outdated) = opened.remove(&connection.id) {
            outdated.driver.close().await;
        }

        let label = || connection.label().to_owned();
        if !dbrew_drivers::secrets_to_ask(connection.engine, &connection.config).is_empty() {
            return Err(McpError::SecretsNeeded(label()));
        }
        let secrets = self
            .store
            .connection_secrets(
                Some(&connection.id),
                &connection.config,
                ConnectionSecrets::default(),
            )
            .await?;
        let known_host = match connection.config.ssh() {
            Some(ssh) => self.store.ssh_host_key(&ssh.host, ssh.port).await?,
            None => None,
        };
        let driver = dbrew_drivers::connect(
            connection.engine,
            &connection.config,
            &secrets,
            known_host.as_deref(),
        )
        .await
        .map_err(|error| match error {
            DriverError::UnknownHostKey { .. } => McpError::HostKeyNeeded(label()),
            other => other.into(),
        })?;
        opened.insert(
            connection.id.clone(),
            Opened {
                engine: connection.engine,
                config: connection.config.clone(),
                driver: Arc::clone(&driver),
            },
        );
        Ok(driver)
    }

    /// Stops the statement on the server when it takes too long.
    async fn run(
        &self,
        driver: &dyn Driver,
        sql: &str,
        read_only: bool,
    ) -> Result<QueryResult, McpError> {
        let run_id = format!("mcp-{}", self.runs.fetch_add(1, Ordering::Relaxed));
        let running = async {
            if read_only {
                driver.run_read_only(&run_id, sql).await
            } else {
                driver.run_query(&run_id, sql).await
            }
        };
        tokio::pin!(running);
        match tokio::time::timeout(QUERY_TIMEOUT, &mut running).await {
            Ok(result) => Ok(result?),
            Err(_) => {
                let _ = driver.stop_query(&run_id).await;
                let _ = tokio::time::timeout(STOP_TIMEOUT, running).await;
                Err(McpError::Timeout)
            }
        }
    }

    pub(crate) async fn record(
        &self,
        client: Option<&str>,
        tool: &'static str,
        connection: Option<&Connection>,
        statement: Option<String>,
        started: Instant,
        result: Result<Done, McpError>,
    ) -> Result<String, McpError> {
        self.log(client, tool, connection, statement, started, result)
            .await
            .map(|done| done.text)
    }

    /// Writes the call to the activity log and hands the result on.
    async fn log(
        &self,
        client: Option<&str>,
        tool: &'static str,
        connection: Option<&Connection>,
        statement: Option<String>,
        started: Instant,
        result: Result<Done, McpError>,
    ) -> Result<Done, McpError> {
        let (ok, outcome) = match &result {
            Ok(done) => (true, done.summary.clone()),
            Err(error) => (false, error.to_string()),
        };
        let call = McpCall {
            client: client.map(str::to_owned),
            connection: connection.map(|connection| connection.label().to_owned()),
            tool,
            statement,
            ok,
            outcome,
            duration_ms: u32::try_from(started.elapsed().as_millis()).unwrap_or(u32::MAX),
        };
        // A log that cannot be written must not fail the call.
        let _ = self.store.log_mcp_call(&call).await;
        result
    }
}

#[cfg(test)]
mod tests {
    use std::collections::{BTreeMap, BTreeSet};

    use dbrew_core::{ConnectionInput, FieldValue, McpLogEntry, ServerEndpoint};
    use dbrew_store::MemorySecrets;

    use super::*;

    /// Answers every request the same way and remembers what it was asked.
    struct Answer {
        approve: bool,
        asked: Mutex<Vec<ApprovalRequest>>,
    }

    #[async_trait]
    impl AppUi for Answer {
        async fn approve(&self, request: ApprovalRequest) -> bool {
            self.asked.lock().await.push(request);
            self.approve
        }

        async fn save_connection(&self, _request: DraftRequest) -> DraftAnswer {
            DraftAnswer::NoAnswer
        }

        async fn draw_diagram(&self, _request: DiagramRequest) -> Result<McpDrawing, McpError> {
            Err(McpError::NotDrawn)
        }

        fn workspace_changed(&self) {}
    }

    struct Setup {
        mcp: Mcp,
        store: Store,
        answer: Arc<Answer>,
    }

    async fn setup(approve: bool) -> Setup {
        let store = Store::in_memory(Arc::new(MemorySecrets::default()))
            .await
            .unwrap();
        let answer = Arc::new(Answer {
            approve,
            asked: Mutex::default(),
        });
        let mcp = Mcp::new(
            store.clone(),
            Sessions::default(),
            answer.clone(),
            PathBuf::new(),
        );
        Setup { mcp, store, answer }
    }

    /// A connection nothing listens on, with a password that is not saved: a tool that gets past
    /// the access check stops at `SecretsNeeded`, before any network.
    fn input(access: AiAccess, environment: Option<Environment>) -> ConnectionInput {
        ConnectionInput {
            project_id: None,
            name: Some("Shop".to_owned()),
            engine: Engine::Postgres,
            environment,
            ai_access: access,
            config: ConnectionConfig {
                endpoint: Endpoint::Server(ServerEndpoint {
                    host: "db.internal".to_owned(),
                    port: 5432,
                    ssh: None,
                }),
                auth_method: Some("password".to_owned()),
                values: BTreeMap::from([
                    ("database".to_owned(), FieldValue::Text("shop".to_owned())),
                    ("user".to_owned(), FieldValue::Text("app".to_owned())),
                ]),
                saved_secrets: BTreeSet::new(),
            },
        }
    }

    async fn connection(
        setup: &Setup,
        access: AiAccess,
        environment: Option<Environment>,
    ) -> String {
        setup
            .store
            .create_connection(&input(access, environment), &ConnectionSecrets::default())
            .await
            .unwrap()
            .id
    }

    async fn last_call(setup: &Setup) -> McpLogEntry {
        setup.store.mcp_log(1).await.unwrap().remove(0)
    }

    #[tokio::test]
    async fn lists_a_connection_with_its_project_environment_and_access() {
        let setup = setup(true).await;
        let project = setup.store.create_project("Webshop").await.unwrap();
        let mut input = input(AiAccess::Schema, Some(Environment::Production));
        input.project_id = Some(project.id);
        let created = setup
            .store
            .create_connection(&input, &ConnectionSecrets::default())
            .await
            .unwrap();

        let listed = setup.mcp.list_connections(None).await.unwrap();

        let listed: serde_json::Value = serde_json::from_str(&listed).unwrap();
        assert_eq!(
            listed,
            json!([{
                "id": created.id,
                "name": "Shop",
                "project": "Webshop",
                "engine": "PostgreSQL",
                "environment": "production",
                "access": "schema",
                "address": "db.internal:5432",
                "database": "shop",
            }])
        );
    }

    #[tokio::test]
    async fn a_saved_password_is_never_listed() {
        let setup = setup(true).await;
        let mut input = input(AiAccess::Write, None);
        input.config.saved_secrets = ["password".to_owned()].into();
        let secrets = ConnectionSecrets([("password".to_owned(), "hunter2".to_owned())].into());
        setup
            .store
            .create_connection(&input, &secrets)
            .await
            .unwrap();

        let listed = setup.mcp.list_connections(None).await.unwrap();

        assert!(!listed.contains("hunter2"), "{listed}");
    }

    #[tokio::test]
    async fn refuses_what_the_access_of_the_connection_does_not_cover() {
        let cases = [
            (AiAccess::None, "describe_schema"),
            (AiAccess::None, "get_diagram"),
            (AiAccess::None, "query"),
            (AiAccess::None, "execute"),
            (AiAccess::Schema, "query"),
            (AiAccess::Schema, "execute"),
            (AiAccess::Read, "execute"),
            (AiAccess::Read, "create_database"),
        ];
        for (access, tool) in cases {
            let setup = setup(true).await;
            let id = connection(&setup, access, None).await;

            let result = match tool {
                "describe_schema" => setup.mcp.describe_schema(None, &id, None).await,
                "get_diagram" => setup
                    .mcp
                    .get_diagram(None, &id, None, None)
                    .await
                    .map(|diagram| diagram.text),
                "query" => setup.mcp.query(None, &id, "SELECT 1", None).await,
                "create_database" => {
                    setup
                        .mcp
                        .create_database(None, &id, "analytics", None, None)
                        .await
                }
                _ => setup.mcp.execute(None, &id, "DELETE FROM orders").await,
            };

            assert!(
                matches!(result, Err(McpError::Forbidden { .. })),
                "{tool} with {access:?}: {result:?}"
            );
        }
    }

    #[tokio::test]
    async fn lets_through_what_the_access_covers() {
        let cases = [
            (AiAccess::Schema, "describe_schema"),
            (AiAccess::Schema, "get_diagram"),
            (AiAccess::Read, "describe_schema"),
            (AiAccess::Read, "query"),
            (AiAccess::Write, "query"),
            (AiAccess::Write, "execute"),
            (AiAccess::Write, "create_database"),
        ];
        for (access, tool) in cases {
            let setup = setup(true).await;
            let id = connection(&setup, access, None).await;

            let result = match tool {
                "describe_schema" => setup.mcp.describe_schema(None, &id, None).await,
                "get_diagram" => setup
                    .mcp
                    .get_diagram(None, &id, None, None)
                    .await
                    .map(|diagram| diagram.text),
                "query" => setup.mcp.query(None, &id, "SELECT 1", None).await,
                "create_database" => {
                    setup
                        .mcp
                        .create_database(None, &id, "analytics", None, None)
                        .await
                }
                _ => setup.mcp.execute(None, &id, "DELETE FROM orders").await,
            };

            assert!(
                matches!(result, Err(McpError::SecretsNeeded(_))),
                "{tool} with {access:?}: {result:?}"
            );
        }
    }

    #[tokio::test]
    async fn says_how_to_change_the_access_when_it_refuses() {
        let setup = setup(true).await;
        let id = connection(&setup, AiAccess::Schema, None).await;

        let error = setup
            .mcp
            .query(None, &id, "SELECT 1", None)
            .await
            .unwrap_err();

        assert_eq!(
            error.to_string(),
            "AI access to Shop is \"schema\" and this needs \"read\": the user can change it in DBrew, under Settings > MCP"
        );
    }

    #[tokio::test]
    async fn a_change_on_production_runs_only_when_the_user_approves_it() {
        let setup = setup(false).await;
        let id = connection(&setup, AiAccess::Write, Some(Environment::Production)).await;

        let result = setup
            .mcp
            .execute(Some("claude-code"), &id, "DELETE FROM orders")
            .await;

        let asked = setup.answer.asked.lock().await.clone();
        assert!(matches!(result, Err(McpError::NotApproved)), "{result:?}");
        assert_eq!(
            asked,
            [ApprovalRequest {
                connection_id: id,
                connection: "Shop".to_owned(),
                client: Some("claude-code".to_owned()),
                sql: "DELETE FROM orders".to_owned(),
            }]
        );
    }

    #[tokio::test]
    async fn an_approved_change_on_production_goes_on_to_the_database() {
        let setup = setup(true).await;
        let id = connection(&setup, AiAccess::Write, Some(Environment::Production)).await;

        let result = setup.mcp.execute(None, &id, "DELETE FROM orders").await;

        assert!(
            matches!(result, Err(McpError::SecretsNeeded(_))),
            "{result:?}"
        );
    }

    #[tokio::test]
    async fn asks_for_no_approval_outside_production_or_for_reading() {
        let setup = setup(false).await;
        let testing = connection(&setup, AiAccess::Write, Some(Environment::Testing)).await;
        let production = connection(&setup, AiAccess::Write, Some(Environment::Production)).await;

        let _ = setup
            .mcp
            .execute(None, &testing, "DELETE FROM orders")
            .await;
        let _ = setup.mcp.query(None, &production, "SELECT 1", None).await;

        assert!(setup.answer.asked.lock().await.is_empty());
    }

    #[tokio::test]
    async fn is_not_asked_to_approve_what_the_access_forbids_anyway() {
        let setup = setup(true).await;
        let id = connection(&setup, AiAccess::Read, Some(Environment::Production)).await;

        let _ = setup.mcp.execute(None, &id, "DELETE FROM orders").await;

        assert!(setup.answer.asked.lock().await.is_empty());
    }

    #[tokio::test]
    async fn reports_a_connection_id_that_does_not_exist() {
        let setup = setup(true).await;

        let error = setup
            .mcp
            .query(None, "nope", "SELECT 1", None)
            .await
            .unwrap_err();

        assert!(matches!(error, McpError::UnknownConnection(id) if id == "nope"));
    }

    #[tokio::test]
    async fn writes_a_refused_call_to_the_activity_log() {
        let setup = setup(true).await;
        let id = connection(&setup, AiAccess::None, None).await;

        let _ = setup
            .mcp
            .query(Some("claude-code"), &id, "SELECT * FROM customers", None)
            .await;

        let call = last_call(&setup).await;
        assert_eq!(
            (
                call.client.as_deref(),
                call.connection.as_deref(),
                call.tool.as_str(),
                call.statement.as_deref(),
                call.ok,
                call.outcome.starts_with("AI access to Shop is \"none\""),
            ),
            (
                Some("claude-code"),
                Some("Shop"),
                "query",
                Some("SELECT * FROM customers"),
                false,
                true
            )
        );
    }

    #[tokio::test]
    async fn writes_a_call_that_worked_to_the_activity_log() {
        let setup = setup(true).await;
        connection(&setup, AiAccess::Read, None).await;

        setup.mcp.list_connections(None).await.unwrap();

        let call = last_call(&setup).await;
        assert_eq!(
            (call.tool.as_str(), call.ok, call.outcome.as_str()),
            ("list_connections", true, "1 connection")
        );
    }
}
