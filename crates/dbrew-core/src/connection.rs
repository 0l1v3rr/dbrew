use std::str::FromStr;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::engine::{EndpointKind, Engine};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Environment {
    Development,
    Testing,
    Production,
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
#[error("unknown environment {0:?}")]
pub struct UnknownEnvironment(pub String);

impl Environment {
    pub const fn as_str(self) -> &'static str {
        match self {
            Environment::Development => "development",
            Environment::Testing => "testing",
            Environment::Production => "production",
        }
    }
}

impl FromStr for Environment {
    type Err = UnknownEnvironment;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        match value {
            "development" => Ok(Environment::Development),
            "testing" => Ok(Environment::Testing),
            "production" => Ok(Environment::Production),
            other => Err(UnknownEnvironment(other.to_owned())),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ConnectionConfig {
    Server(ServerConfig),
    File(FileConfig),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ServerConfig {
    pub host: String,
    pub port: u16,
    pub database: String,
    pub username: String,
    pub save_password: bool,
    pub ssh: Option<SshTunnel>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct FileConfig {
    pub path: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SshTunnel {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub auth: SshAuth,
    pub save_credentials: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "method", rename_all = "camelCase")]
pub enum SshAuth {
    Password,
    #[serde(rename_all = "camelCase")]
    PublicKey {
        key_path: String,
    },
    Agent,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Connection {
    pub id: String,
    pub project_id: Option<String>,
    pub name: Option<String>,
    pub engine: Engine,
    pub environment: Option<Environment>,
    pub config: ConnectionConfig,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionInput {
    pub project_id: Option<String>,
    pub name: Option<String>,
    pub engine: Engine,
    pub environment: Option<Environment>,
    pub config: ConnectionConfig,
}

// No Debug on purpose: it holds passwords.
#[derive(Clone, Default, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionSecrets {
    pub password: Option<String>,
    pub ssh_password: Option<String>,
    pub ssh_passphrase: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SecretKind {
    Password,
    SshPassword,
    SshPassphrase,
}

impl SecretKind {
    pub const ALL: [SecretKind; 3] = [
        SecretKind::Password,
        SecretKind::SshPassword,
        SecretKind::SshPassphrase,
    ];

    pub const fn as_str(self) -> &'static str {
        match self {
            SecretKind::Password => "password",
            SecretKind::SshPassword => "ssh-password",
            SecretKind::SshPassphrase => "ssh-passphrase",
        }
    }
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum InvalidConnection {
    #[error("{engine} needs a {expected} connection")]
    WrongKind {
        engine: &'static str,
        expected: &'static str,
    },
    #[error("{0} is required")]
    Missing(&'static str),
    #[error("{0} must be between 1 and 65535")]
    InvalidPort(&'static str),
}

impl ConnectionInput {
    pub fn validate(&self) -> Result<(), InvalidConnection> {
        let spec = self.engine.spec();
        match (&self.config, spec.endpoint) {
            (ConnectionConfig::Server(server), EndpointKind::Server(_)) => server.validate(),
            (ConnectionConfig::File(file), EndpointKind::File) => {
                require(&file.path, "The file path")
            }
            (_, EndpointKind::Server(_)) => Err(InvalidConnection::WrongKind {
                engine: spec.label,
                expected: "server",
            }),
            (_, EndpointKind::File) => Err(InvalidConnection::WrongKind {
                engine: spec.label,
                expected: "file",
            }),
        }
    }

    /// The secrets this config keeps in the keychain: the ones it uses and asks to save.
    pub fn saved_secret_kinds(&self) -> Vec<SecretKind> {
        let ConnectionConfig::Server(server) = &self.config else {
            return Vec::new();
        };
        let mut kinds = Vec::new();
        if server.save_password {
            kinds.push(SecretKind::Password);
        }
        if let Some(ssh) = server.ssh.as_ref().filter(|ssh| ssh.save_credentials) {
            match ssh.auth {
                SshAuth::Password => kinds.push(SecretKind::SshPassword),
                SshAuth::PublicKey { .. } => kinds.push(SecretKind::SshPassphrase),
                SshAuth::Agent => {}
            }
        }
        kinds
    }
}

impl ConnectionSecrets {
    /// The secret of this kind, if one was given and it is not empty.
    pub fn get(&self, kind: SecretKind) -> Option<&str> {
        let secret = match kind {
            SecretKind::Password => &self.password,
            SecretKind::SshPassword => &self.ssh_password,
            SecretKind::SshPassphrase => &self.ssh_passphrase,
        };
        secret.as_deref().filter(|value| !value.is_empty())
    }
}

impl ServerConfig {
    fn validate(&self) -> Result<(), InvalidConnection> {
        require(&self.host, "The host")?;
        require_port(self.port, "The port")?;
        if let Some(ssh) = &self.ssh {
            require(&ssh.host, "The SSH host")?;
            require_port(ssh.port, "The SSH port")?;
            require(&ssh.username, "The SSH user")?;
            if let SshAuth::PublicKey { key_path } = &ssh.auth {
                require(key_path, "The private key")?;
            }
        }
        Ok(())
    }
}

fn require(value: &str, field: &'static str) -> Result<(), InvalidConnection> {
    if value.trim().is_empty() {
        return Err(InvalidConnection::Missing(field));
    }
    Ok(())
}

fn require_port(port: u16, field: &'static str) -> Result<(), InvalidConnection> {
    if port == 0 {
        return Err(InvalidConnection::InvalidPort(field));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn server(ssh: Option<SshTunnel>) -> ServerConfig {
        ServerConfig {
            host: "localhost".to_owned(),
            port: 5432,
            database: "shop".to_owned(),
            username: "dbrew".to_owned(),
            save_password: true,
            ssh,
        }
    }

    fn tunnel(auth: SshAuth) -> SshTunnel {
        SshTunnel {
            host: "bastion.example.com".to_owned(),
            port: 22,
            username: "deploy".to_owned(),
            auth,
            save_credentials: true,
        }
    }

    fn postgres(config: ServerConfig) -> ConnectionInput {
        ConnectionInput {
            project_id: None,
            name: None,
            engine: Engine::Postgres,
            environment: None,
            config: ConnectionConfig::Server(config),
        }
    }

    #[test]
    fn round_trips_every_environment_through_its_name() {
        for environment in [
            Environment::Development,
            Environment::Testing,
            Environment::Production,
        ] {
            assert_eq!(environment.as_str().parse(), Ok(environment));
        }
    }

    #[test]
    fn accepts_a_complete_server_connection() {
        assert_eq!(postgres(server(None)).validate(), Ok(()));
    }

    #[test]
    fn rejects_a_blank_host() {
        let mut config = server(None);
        config.host = "  ".to_owned();

        assert_eq!(
            postgres(config).validate(),
            Err(InvalidConnection::Missing("The host"))
        );
    }

    #[test]
    fn rejects_port_zero() {
        let mut config = server(None);
        config.port = 0;

        assert_eq!(
            postgres(config).validate(),
            Err(InvalidConnection::InvalidPort("The port"))
        );
    }

    #[test]
    fn rejects_a_public_key_tunnel_without_a_key() {
        let config = server(Some(tunnel(SshAuth::PublicKey {
            key_path: String::new(),
        })));

        assert_eq!(
            postgres(config).validate(),
            Err(InvalidConnection::Missing("The private key"))
        );
    }

    #[test]
    fn rejects_a_file_config_for_a_server_engine() {
        let mut connection = postgres(server(None));
        connection.config = ConnectionConfig::File(FileConfig {
            path: "shop.sqlite".to_owned(),
        });

        assert!(matches!(
            connection.validate(),
            Err(InvalidConnection::WrongKind {
                expected: "server",
                ..
            })
        ));
    }

    #[test]
    fn saves_the_secrets_the_config_uses() {
        let connection = postgres(server(Some(tunnel(SshAuth::Password))));

        assert_eq!(
            connection.saved_secret_kinds(),
            [SecretKind::Password, SecretKind::SshPassword]
        );
    }

    #[test]
    fn saves_no_secrets_the_user_did_not_want_saved() {
        let mut config = server(Some(SshTunnel {
            save_credentials: false,
            ..tunnel(SshAuth::Password)
        }));
        config.save_password = false;

        assert!(postgres(config).saved_secret_kinds().is_empty());
    }

    #[test]
    fn saves_the_key_passphrase_for_public_key_tunnels() {
        let connection = postgres(server(Some(tunnel(SshAuth::PublicKey {
            key_path: "~/.ssh/id_ed25519".to_owned(),
        }))));

        assert_eq!(
            connection.saved_secret_kinds(),
            [SecretKind::Password, SecretKind::SshPassphrase]
        );
    }

    #[test]
    fn treats_an_empty_secret_as_none() {
        let secrets = ConnectionSecrets {
            password: Some(String::new()),
            ssh_password: Some("ssh-secret".to_owned()),
            ..ConnectionSecrets::default()
        };

        assert_eq!(
            (
                secrets.get(SecretKind::Password),
                secrets.get(SecretKind::SshPassword)
            ),
            (None, Some("ssh-secret"))
        );
    }

    #[test]
    fn serializes_the_config_with_tags_and_camel_case_keys() {
        let config = ConnectionConfig::Server(server(Some(tunnel(SshAuth::PublicKey {
            key_path: "~/.ssh/id_ed25519".to_owned(),
        }))));

        let json = serde_json::to_value(&config).unwrap();

        assert_eq!(json["kind"], "server");
        assert_eq!(json["savePassword"], true);
        assert_eq!(json["ssh"]["auth"]["method"], "publicKey");
        assert_eq!(json["ssh"]["auth"]["keyPath"], "~/.ssh/id_ed25519");
    }
}
