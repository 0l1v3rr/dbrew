use std::sync::Arc;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use dbrew_core::{
    AccessGrid, ConnectionConfig, ConnectionSecrets, ConnectionTest, DatabaseOptions, Endpoint,
    Engine, Field, ForeignKey, QueryResult, RowChange, SSH_PASSPHRASE, SchemaNode, SchemaObjects,
    SchemaStructure, ServerEndpoint, SshAuth, StructureChange, TableDetails, TablePage, TableQuery,
    TableStructure, UserList,
};

use crate::tunnel::Tunnel;

mod mysql;
mod postgres;
mod sessions;
mod sql;
mod sqlite;
mod tunnel;

pub use sessions::Sessions;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum DriverError {
    #[error("{0} connections are not supported yet")]
    UnsupportedEngine(&'static str),
    #[error("{0}")]
    InvalidSettings(&'static str),
    #[error("there is no file at {0}")]
    MissingFile(String),
    #[error("no answer from the server after {} seconds", CONNECT_TIMEOUT.as_secs())]
    Timeout,
    #[error("could not reach {address}: {reason}")]
    Unreachable { address: String, reason: String },
    #[error("{0}")]
    Database(String),
    #[error("connection {0} is not open")]
    NotConnected(String),
    #[error("SSH: {0}")]
    Ssh(String),
    #[error("the SSH server shows a key that is not trusted: {fingerprint}")]
    UnknownHostKey { fingerprint: String },
    #[error("schema {0} does not exist")]
    UnknownSchema(String),
    #[error("table {0} does not exist")]
    UnknownTable(String),
    #[error("user {0} does not exist")]
    UnknownUser(String),
    #[error("{0}")]
    Forbidden(&'static str),
    #[error("column {0} does not exist")]
    UnknownColumn(String),
    #[error("{0}")]
    InvalidFilter(&'static str),
    #[error("{0}")]
    InvalidChange(&'static str),
    #[error("a row was changed or deleted in the meantime, so nothing was saved")]
    RowNotFound,
    #[error(
        "the SQL left a transaction open, so its changes were rolled back: every run is a session of its own, put BEGIN and COMMIT in one run"
    )]
    OpenTransaction,
    #[error("a read-only query is one statement: send the statements one by one")]
    SeveralStatements,
}

/// One open connection to a database. Everything outside this crate talks to an engine only
/// through this trait (D-016, D-020).
#[async_trait]
pub trait Driver: Send + Sync {
    /// The product and version of the server, for example "PostgreSQL 18.1".
    async fn server_version(&self) -> Result<String, DriverError>;
    async fn schema(&self) -> Result<Vec<SchemaNode>, DriverError>;
    /// The foreign keys of every table in `schema`.
    async fn foreign_keys(&self) -> Result<Vec<ForeignKey>, DriverError>;
    /// Nullable, unique and indexed columns and the row estimate of every table in `schema`.
    async fn table_details(&self) -> Result<Vec<TableDetails>, DriverError>;
    /// What the Structure tab lists for a schema: its tables and views with their sizes and what
    /// the user may do to them. `schema` is the id of its node.
    async fn schema_structure(&self, schema: &str) -> Result<SchemaStructure, DriverError>;
    /// The functions, triggers and enum types of a schema, with their source.
    async fn schema_objects(&self, schema: &str) -> Result<SchemaObjects, DriverError>;
    /// The columns, indexes and foreign keys of a table or view. `table` is the id of its node.
    async fn table_structure(&self, table: &str) -> Result<TableStructure, DriverError>;
    /// The encodings and collations a new database on this server can have.
    async fn database_options(&self) -> Result<DatabaseOptions, DriverError>;
    /// The users and roles of the server.
    async fn users(&self) -> Result<UserList, DriverError>;
    /// What every user may do with a table or view. `table` is the id of its node.
    async fn table_access(&self, table: &str) -> Result<AccessGrid, DriverError>;
    /// What a user may do in a schema: with the schema itself and what is above it, and with
    /// each of its tables.
    async fn user_access(&self, user: &str, schema: &str) -> Result<AccessGrid, DriverError>;
    /// The SQL that makes a change to the structure. It runs nothing: the user reads the SQL
    /// first, and `run_query` runs it.
    async fn structure_sql(&self, change: &StructureChange) -> Result<String, DriverError>;
    /// One page of the rows of a table. `table` is the id of its schema node.
    async fn table_page(&self, table: &str, query: &TableQuery) -> Result<TablePage, DriverError>;
    /// Counts the rows of a table or view that meet a filter, as in `TableQuery`; an empty one
    /// counts all. It reads them, so it can take long: `run_id` works as in `run_query`.
    async fn count_rows(&self, run_id: &str, table: &str, filter: &str)
    -> Result<f64, DriverError>;
    /// Applies all changes or none of them.
    async fn apply_changes(&self, table: &str, changes: &[RowChange]) -> Result<(), DriverError>;
    /// Runs SQL as the user wrote it, one statement or several. Every run is a session of its
    /// own: settings and transactions do not carry over to the next run. The caller picks
    /// `run_id`, which names the run to `stop_query`.
    async fn run_query(&self, run_id: &str, sql: &str) -> Result<QueryResult, DriverError>;
    /// Runs one statement that cannot change the database: the server refuses a write, and a
    /// second statement is refused too, so nothing can follow a `COMMIT`. `run_id` works as in
    /// `run_query`.
    async fn run_read_only(&self, run_id: &str, sql: &str) -> Result<QueryResult, DriverError>;
    /// Cancels a run on the server, which makes its `run_query` fail. A run that has ended is
    /// left alone.
    async fn stop_query(&self, run_id: &str) -> Result<(), DriverError>;
    async fn close(&self);
}

struct Tunneled {
    driver: Arc<dyn Driver>,
    tunnel: Tunnel,
}

#[async_trait]
impl Driver for Tunneled {
    async fn server_version(&self) -> Result<String, DriverError> {
        self.driver.server_version().await
    }

    async fn schema(&self) -> Result<Vec<SchemaNode>, DriverError> {
        self.driver.schema().await
    }

    async fn foreign_keys(&self) -> Result<Vec<ForeignKey>, DriverError> {
        self.driver.foreign_keys().await
    }

    async fn table_details(&self) -> Result<Vec<TableDetails>, DriverError> {
        self.driver.table_details().await
    }

    async fn schema_structure(&self, schema: &str) -> Result<SchemaStructure, DriverError> {
        self.driver.schema_structure(schema).await
    }

    async fn schema_objects(&self, schema: &str) -> Result<SchemaObjects, DriverError> {
        self.driver.schema_objects(schema).await
    }

    async fn table_structure(&self, table: &str) -> Result<TableStructure, DriverError> {
        self.driver.table_structure(table).await
    }

    async fn database_options(&self) -> Result<DatabaseOptions, DriverError> {
        self.driver.database_options().await
    }

    async fn users(&self) -> Result<UserList, DriverError> {
        self.driver.users().await
    }

    async fn table_access(&self, table: &str) -> Result<AccessGrid, DriverError> {
        self.driver.table_access(table).await
    }

    async fn user_access(&self, user: &str, schema: &str) -> Result<AccessGrid, DriverError> {
        self.driver.user_access(user, schema).await
    }

    async fn structure_sql(&self, change: &StructureChange) -> Result<String, DriverError> {
        self.driver.structure_sql(change).await
    }

    async fn table_page(&self, table: &str, query: &TableQuery) -> Result<TablePage, DriverError> {
        self.driver.table_page(table, query).await
    }

    async fn count_rows(
        &self,
        run_id: &str,
        table: &str,
        filter: &str,
    ) -> Result<f64, DriverError> {
        self.driver.count_rows(run_id, table, filter).await
    }

    async fn apply_changes(&self, table: &str, changes: &[RowChange]) -> Result<(), DriverError> {
        self.driver.apply_changes(table, changes).await
    }

    async fn run_query(&self, run_id: &str, sql: &str) -> Result<QueryResult, DriverError> {
        self.driver.run_query(run_id, sql).await
    }

    async fn run_read_only(&self, run_id: &str, sql: &str) -> Result<QueryResult, DriverError> {
        self.driver.run_read_only(run_id, sql).await
    }

    async fn stop_query(&self, run_id: &str) -> Result<(), DriverError> {
        self.driver.stop_query(run_id).await
    }

    async fn close(&self) {
        self.driver.close().await;
        self.tunnel.close().await;
    }
}

/// The secrets to ask the user for before connecting: the ones that are not saved. The key
/// passphrase is asked for only when the key file has one.
pub fn secrets_to_ask(engine: Engine, config: &ConnectionConfig) -> Vec<Field> {
    let mut fields = config.unsaved_secrets(engine);
    let key_needs_none = config.ssh().is_some_and(|ssh| match &ssh.auth {
        SshAuth::PublicKey { key_path } => !tunnel::key_is_encrypted(key_path),
        SshAuth::Password | SshAuth::Agent => false,
    });
    if key_needs_none {
        fields.retain(|field| field.key != SSH_PASSPHRASE);
    }
    fields
}

/// Opens a connection with the driver of the engine, through the SSH tunnel of the config when it
/// has one. `known_host` is the fingerprint of the SSH server key to accept: any other key fails
/// with `UnknownHostKey`.
pub async fn connect(
    engine: Engine,
    config: &ConnectionConfig,
    secrets: &ConnectionSecrets,
    known_host: Option<&str>,
) -> Result<Arc<dyn Driver>, DriverError> {
    if engine.spec().coming_soon {
        return Err(DriverError::UnsupportedEngine(engine.spec().label));
    }
    let connecting = async {
        let Endpoint::Server(server @ ServerEndpoint { ssh: Some(ssh), .. }) = &config.endpoint
        else {
            return direct(engine, config, secrets).await;
        };
        let tunnel = Tunnel::open(ssh, secrets, &server.host, server.port, known_host).await?;
        let local = ConnectionConfig {
            endpoint: Endpoint::Server(ServerEndpoint {
                host: "127.0.0.1".to_owned(),
                port: tunnel.port(),
                ssh: None,
            }),
            ..config.clone()
        };
        match direct(engine, &local, secrets).await {
            Ok(driver) => Ok(Arc::new(Tunneled { driver, tunnel }) as Arc<dyn Driver>),
            Err(error) => {
                tunnel.close().await;
                Err(match error {
                    DriverError::Unreachable { reason, .. } => DriverError::Unreachable {
                        address: Tunnel::target(ssh, &server.host, server.port),
                        reason,
                    },
                    other => other,
                })
            }
        }
    };
    tokio::time::timeout(CONNECT_TIMEOUT, connecting)
        .await
        .map_err(|_| DriverError::Timeout)?
}

/// The one place that maps engines to drivers.
async fn direct(
    engine: Engine,
    config: &ConnectionConfig,
    secrets: &ConnectionSecrets,
) -> Result<Arc<dyn Driver>, DriverError> {
    match engine {
        Engine::Postgres => Ok(Arc::new(postgres::connect(config, secrets).await?)),
        Engine::Mysql => Ok(Arc::new(
            mysql::connect(config, secrets, mysql::Flavor::Mysql).await?,
        )),
        Engine::Mariadb => Ok(Arc::new(
            mysql::connect(config, secrets, mysql::Flavor::Mariadb).await?,
        )),
        Engine::Sqlite => Ok(Arc::new(sqlite::connect(config).await?)),
        Engine::Redis => Err(DriverError::UnsupportedEngine(engine.spec().label)),
    }
}

/// Connects, asks the server who it is and disconnects again.
pub async fn test(
    engine: Engine,
    config: &ConnectionConfig,
    secrets: &ConnectionSecrets,
    known_host: Option<&str>,
) -> Result<ConnectionTest, DriverError> {
    let started = Instant::now();
    let driver = connect(engine, config, secrets, known_host).await?;
    let server = driver.server_version().await;
    driver.close().await;
    Ok(ConnectionTest {
        server: server?,
        elapsed_ms: u32::try_from(started.elapsed().as_millis()).unwrap_or(u32::MAX),
    })
}

#[cfg(test)]
mod tests {
    use std::collections::{BTreeMap, BTreeSet};

    use dbrew_core::{FileEndpoint, SshTunnel};

    use super::*;

    fn server(ssh: Option<SshTunnel>) -> ConnectionConfig {
        ConnectionConfig {
            endpoint: Endpoint::Server(ServerEndpoint {
                host: "localhost".to_owned(),
                port: 1,
                ssh,
            }),
            auth_method: Some("password".to_owned()),
            values: BTreeMap::new(),
            saved_secrets: BTreeSet::new(),
        }
    }

    async fn connect_error(engine: Engine, config: ConnectionConfig) -> DriverError {
        match connect(engine, &config, &ConnectionSecrets::default(), None).await {
            Ok(_) => panic!("connected to {engine:?}"),
            Err(error) => error,
        }
    }

    fn tunnel(auth: SshAuth) -> SshTunnel {
        SshTunnel {
            host: "localhost".to_owned(),
            port: 1,
            username: "deploy".to_owned(),
            auth,
        }
    }

    #[tokio::test]
    async fn says_which_ssh_server_it_could_not_reach() {
        let config = server(Some(tunnel(SshAuth::Agent)));

        let error = connect_error(Engine::Postgres, config).await;

        assert!(
            matches!(&error, DriverError::Unreachable { address, .. } if address == "localhost:1"),
            "{error:?}"
        );
    }

    #[tokio::test]
    async fn opens_no_tunnel_for_an_engine_that_has_no_driver_yet() {
        let config = server(Some(tunnel(SshAuth::Agent)));

        let error = connect_error(Engine::Redis, config).await;

        assert_eq!(error.to_string(), "Redis connections are not supported yet");
    }

    #[test]
    fn asks_for_no_passphrase_when_the_key_file_has_none() {
        let config = server(Some(tunnel(SshAuth::PublicKey {
            key_path: "/nowhere/id_ed25519".to_owned(),
        })));

        let keys: Vec<_> = secrets_to_ask(Engine::Postgres, &config)
            .iter()
            .map(|field| field.key)
            .collect();

        assert_eq!(keys, ["password"]);
    }

    #[tokio::test]
    async fn names_the_engine_that_has_no_driver_yet() {
        let error = connect_error(Engine::Redis, server(None)).await;

        assert_eq!(error.to_string(), "Redis connections are not supported yet");
    }

    #[tokio::test]
    async fn says_which_address_it_could_not_reach() {
        let error = connect_error(Engine::Postgres, server(None)).await;

        assert!(
            matches!(&error, DriverError::Unreachable { address, .. } if address == "localhost:1"),
            "{error:?}"
        );
    }

    #[tokio::test]
    async fn refuses_a_file_endpoint_for_a_server_engine() {
        let mut config = server(None);
        config.endpoint = Endpoint::File(FileEndpoint {
            path: "shop.sqlite".to_owned(),
        });

        let error = connect_error(Engine::Postgres, config).await;

        assert!(matches!(error, DriverError::InvalidSettings(_)));
    }
}
