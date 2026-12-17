use std::sync::Arc;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use dbrew_core::{
    ConnectionConfig, ConnectionSecrets, ConnectionTest, Endpoint, Engine, SchemaNode,
    ServerEndpoint,
};

mod postgres;
mod sessions;

pub use sessions::Sessions;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum DriverError {
    #[error("{0} connections are not supported yet")]
    UnsupportedEngine(&'static str),
    #[error("SSH tunnels are not supported yet")]
    UnsupportedSsh,
    #[error("{0}")]
    InvalidSettings(&'static str),
    #[error("no answer from the server after {} seconds", CONNECT_TIMEOUT.as_secs())]
    Timeout,
    #[error("could not reach {address}: {reason}")]
    Unreachable { address: String, reason: String },
    #[error("{0}")]
    Database(String),
    #[error("connection {0} is not open")]
    NotConnected(String),
}

/// One open connection to a database. Everything outside this crate talks to an engine only
/// through this trait (D-016, D-020).
#[async_trait]
pub trait Driver: Send + Sync {
    /// The product and version of the server, for example "PostgreSQL 18.1".
    async fn server_version(&self) -> Result<String, DriverError>;
    async fn schema(&self) -> Result<Vec<SchemaNode>, DriverError>;
    async fn close(&self);
}

/// Opens a connection with the driver of the engine. The one place that maps engines to drivers.
pub async fn connect(
    engine: Engine,
    config: &ConnectionConfig,
    secrets: &ConnectionSecrets,
) -> Result<Arc<dyn Driver>, DriverError> {
    if let Endpoint::Server(ServerEndpoint { ssh: Some(_), .. }) = &config.endpoint {
        return Err(DriverError::UnsupportedSsh);
    }
    let connecting = async {
        let driver: Arc<dyn Driver> = match engine {
            Engine::Postgres => Arc::new(postgres::connect(config, secrets).await?),
            Engine::Mysql | Engine::Sqlite | Engine::Redis => {
                return Err(DriverError::UnsupportedEngine(engine.spec().label));
            }
        };
        Ok(driver)
    };
    tokio::time::timeout(CONNECT_TIMEOUT, connecting)
        .await
        .map_err(|_| DriverError::Timeout)?
}

/// Connects, asks the server who it is and disconnects again.
pub async fn test(
    engine: Engine,
    config: &ConnectionConfig,
    secrets: &ConnectionSecrets,
) -> Result<ConnectionTest, DriverError> {
    let started = Instant::now();
    let driver = connect(engine, config, secrets).await?;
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

    use dbrew_core::{FileEndpoint, SshAuth, SshTunnel};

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
        match connect(engine, &config, &ConnectionSecrets::default()).await {
            Ok(_) => panic!("connected to {engine:?}"),
            Err(error) => error,
        }
    }

    #[tokio::test]
    async fn refuses_an_ssh_tunnel_until_tunnels_exist() {
        let config = server(Some(SshTunnel {
            host: "bastion".to_owned(),
            port: 22,
            username: "deploy".to_owned(),
            auth: SshAuth::Agent,
        }));

        let error = connect_error(Engine::Postgres, config).await;

        assert_eq!(error, DriverError::UnsupportedSsh);
    }

    #[tokio::test]
    async fn names_the_engine_that_has_no_driver_yet() {
        let error = connect_error(Engine::Mysql, server(None)).await;

        assert_eq!(error.to_string(), "MySQL connections are not supported yet");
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
