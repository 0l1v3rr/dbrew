use std::collections::{BTreeMap, BTreeSet};
use std::str::FromStr;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::engine::{EndpointSpec, Engine, EngineSpec, Field, FieldKind};
use crate::mcp::AiAccess;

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
    pub const ALL: [Environment; 3] = [
        Environment::Development,
        Environment::Testing,
        Environment::Production,
    ];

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
        Environment::ALL
            .into_iter()
            .find(|environment| environment.as_str() == value)
            .ok_or_else(|| UnknownEnvironment(value.to_owned()))
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionConfig {
    pub endpoint: Endpoint,
    pub auth_method: Option<String>,
    pub values: BTreeMap<String, FieldValue>,
    pub saved_secrets: BTreeSet<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Endpoint {
    Server(ServerEndpoint),
    File(FileEndpoint),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ServerEndpoint {
    pub host: String,
    pub port: u16,
    pub ssh: Option<SshTunnel>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct FileEndpoint {
    pub path: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(untagged)]
pub enum FieldValue {
    Bool(bool),
    Number(i32),
    Text(String),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SshTunnel {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub auth: SshAuth,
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
    pub ai_access: AiAccess,
    pub config: ConnectionConfig,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionInput {
    pub project_id: Option<String>,
    pub name: Option<String>,
    pub engine: Engine,
    pub environment: Option<Environment>,
    pub ai_access: AiAccess,
    pub config: ConnectionConfig,
}

// No Debug on purpose: it holds passwords.
#[derive(Clone, Default, Deserialize, Type)]
#[serde(transparent)]
pub struct ConnectionSecrets(pub BTreeMap<String, String>);

/// What a successful connection test reports back to the user.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionTest {
    pub server: String,
    pub elapsed_ms: u32,
}

pub const SSH_PASSWORD: &str = "ssh-password";
pub const SSH_PASSPHRASE: &str = "ssh-passphrase";

const SSH_PASSWORD_FIELD: Field = Field::new(SSH_PASSWORD, "SSH Password", FieldKind::Secret);
const SSH_PASSPHRASE_FIELD: Field = Field::new(SSH_PASSPHRASE, "Key Passphrase", FieldKind::Secret);

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum InvalidConnection {
    #[error("{engine} needs a {expected} connection")]
    WrongEndpoint {
        engine: &'static str,
        expected: &'static str,
    },
    #[error("{0} is required")]
    Missing(&'static str),
    #[error("{0} must be between 1 and 65535")]
    InvalidPort(&'static str),
    #[error("{engine} has no authentication method {method:?}")]
    UnknownAuthMethod {
        engine: &'static str,
        method: String,
    },
    #[error("{engine} has no setting {key:?}")]
    UnknownField { engine: &'static str, key: String },
    #[error("{0} has a value of the wrong type")]
    WrongType(&'static str),
    #[error("{0} is out of range")]
    OutOfRange(&'static str),
    #[error("{0} is not one of its options")]
    UnknownOption(&'static str),
    #[error("{0} is a secret and cannot be stored in the settings")]
    SecretInSettings(&'static str),
    #[error("{engine} has no secret {name:?} to save")]
    UnknownSecret { engine: &'static str, name: String },
}

impl ConnectionInput {
    pub fn validate(&self) -> Result<(), InvalidConnection> {
        let spec = self.engine.spec();
        match (&self.config.endpoint, spec.endpoint) {
            (Endpoint::Server(server), EndpointSpec::Server { .. }) => server.validate()?,
            (Endpoint::File(file), EndpointSpec::File) => require(&file.path, "File path")?,
            (_, EndpointSpec::Server { .. }) => return Err(wrong_endpoint(spec, "server")),
            (_, EndpointSpec::File) => return Err(wrong_endpoint(spec, "file")),
        }

        let fields = self.active_fields()?;
        for field in &fields {
            check_value(field, self.config.values.get(field.key))?;
        }
        let unknown = |key: &String| InvalidConnection::UnknownField {
            engine: spec.label,
            key: key.clone(),
        };
        for key in self.config.values.keys() {
            if !fields.iter().any(|field| field.key == key) {
                return Err(unknown(key));
            }
        }
        let ssh_secret = self
            .config
            .ssh()
            .and_then(|ssh| ssh.auth.secret_field())
            .map(|field| field.key);
        for name in &self.config.saved_secrets {
            let secret = ssh_secret == Some(name.as_str())
                || fields
                    .iter()
                    .any(|field| field.key == name && field.kind == FieldKind::Secret);
            if !secret {
                return Err(InvalidConnection::UnknownSecret {
                    engine: spec.label,
                    name: name.clone(),
                });
            }
        }
        Ok(())
    }

    fn active_fields(&self) -> Result<Vec<&'static Field>, InvalidConnection> {
        let spec = self.engine.spec();
        let method =
            match (&self.config.auth_method, spec.auth_methods.is_empty()) {
                (None, true) => None,
                (None, false) => return Err(InvalidConnection::Missing("Authentication method")),
                (Some(id), _) => Some(spec.auth_method(id).ok_or_else(|| {
                    InvalidConnection::UnknownAuthMethod {
                        engine: spec.label,
                        method: id.clone(),
                    }
                })?),
            };
        Ok(spec
            .fields
            .iter()
            .chain(method.into_iter().flat_map(|method| method.fields))
            .collect())
    }
}

impl Connection {
    /// The name the user sees: the one they gave, or else the database, the host or the file.
    pub fn label(&self) -> &str {
        let place = match &self.config.endpoint {
            Endpoint::Server(server) => server.host.as_str(),
            Endpoint::File(file) => file.path.rsplit(['/', '\\']).next().unwrap_or(&file.path),
        };
        self.name
            .as_deref()
            .or_else(|| self.config.text("database"))
            .map(str::trim)
            .filter(|name| !name.is_empty())
            .unwrap_or(place)
    }
}

impl ConnectionConfig {
    pub fn text(&self, key: &str) -> Option<&str> {
        match self.values.get(key)? {
            FieldValue::Text(text) => Some(text),
            FieldValue::Bool(_) | FieldValue::Number(_) => None,
        }
    }

    pub fn ssh(&self) -> Option<&SshTunnel> {
        match &self.endpoint {
            Endpoint::Server(server) => server.ssh.as_ref(),
            Endpoint::File(_) => None,
        }
    }

    /// Every secret field this connection has, of the engine and of the SSH tunnel.
    pub fn secret_fields(&self, engine: Engine) -> Vec<Field> {
        let spec = engine.spec();
        let method = self
            .auth_method
            .as_deref()
            .and_then(|id| spec.auth_method(id));
        let ssh = self.ssh().and_then(|ssh| ssh.auth.secret_field());
        spec.fields
            .iter()
            .chain(method.into_iter().flat_map(|method| method.fields))
            .chain(&ssh)
            .filter(|field| field.kind == FieldKind::Secret)
            .copied()
            .collect()
    }

    /// The secret fields the user chose not to save: they are asked for on every connect.
    pub fn unsaved_secrets(&self, engine: Engine) -> Vec<Field> {
        let mut fields = self.secret_fields(engine);
        fields.retain(|field| !self.saved_secrets.contains(field.key));
        fields
    }
}

impl SshAuth {
    const fn secret_field(&self) -> Option<Field> {
        match self {
            SshAuth::Password => Some(SSH_PASSWORD_FIELD),
            SshAuth::PublicKey { .. } => Some(SSH_PASSPHRASE_FIELD),
            SshAuth::Agent => None,
        }
    }
}

impl ConnectionSecrets {
    pub fn get(&self, name: &str) -> Option<&str> {
        self.0
            .get(name)
            .map(String::as_str)
            .filter(|value| !value.is_empty())
    }
}

impl ServerEndpoint {
    fn validate(&self) -> Result<(), InvalidConnection> {
        require(&self.host, "Host")?;
        require_port(self.port, "Port")?;
        if let Some(ssh) = &self.ssh {
            require(&ssh.host, "SSH host")?;
            require_port(ssh.port, "SSH port")?;
            require(&ssh.username, "SSH user")?;
            if let SshAuth::PublicKey { key_path } = &ssh.auth {
                require(key_path, "Private key")?;
            }
        }
        Ok(())
    }
}

fn wrong_endpoint(spec: EngineSpec, expected: &'static str) -> InvalidConnection {
    InvalidConnection::WrongEndpoint {
        engine: spec.label,
        expected,
    }
}

fn check_value(field: &Field, value: Option<&FieldValue>) -> Result<(), InvalidConnection> {
    let label = field.label;
    match (field.kind, value) {
        (FieldKind::Secret, Some(_)) => Err(InvalidConnection::SecretInSettings(label)),
        (FieldKind::Secret, None) | (FieldKind::Toggle { .. }, Some(FieldValue::Bool(_))) => Ok(()),
        (_, None) if field.required => Err(InvalidConnection::Missing(label)),
        (_, None) => Ok(()),
        (FieldKind::Text { .. } | FieldKind::File, Some(FieldValue::Text(text))) => {
            if field.required {
                require(text, label)?;
            }
            Ok(())
        }
        (FieldKind::Choice { options, .. }, Some(FieldValue::Text(text))) => {
            if options.iter().any(|option| option.value == text) {
                Ok(())
            } else {
                Err(InvalidConnection::UnknownOption(label))
            }
        }
        (FieldKind::Number { min, max, .. }, Some(FieldValue::Number(number))) => {
            let fits = min.is_none_or(|min| *number >= min) && max.is_none_or(|max| *number <= max);
            if fits {
                Ok(())
            } else {
                Err(InvalidConnection::OutOfRange(label))
            }
        }
        (_, Some(_)) => Err(InvalidConnection::WrongType(label)),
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
    use crate::engine::ChoiceOption;

    fn server(ssh: Option<SshTunnel>) -> ConnectionConfig {
        ConnectionConfig {
            endpoint: Endpoint::Server(ServerEndpoint {
                host: "localhost".to_owned(),
                port: 5432,
                ssh,
            }),
            auth_method: Some("password".to_owned()),
            values: BTreeMap::from([
                ("database".to_owned(), FieldValue::Text("shop".to_owned())),
                ("user".to_owned(), FieldValue::Text("dbrew".to_owned())),
            ]),
            saved_secrets: BTreeSet::from(["password".to_owned()]),
        }
    }

    fn tunnel(auth: SshAuth) -> SshTunnel {
        SshTunnel {
            host: "bastion.example.com".to_owned(),
            port: 22,
            username: "deploy".to_owned(),
            auth,
        }
    }

    fn connection(engine: Engine, config: ConnectionConfig) -> ConnectionInput {
        ConnectionInput {
            project_id: None,
            name: None,
            engine,
            environment: None,
            ai_access: AiAccess::default(),
            config,
        }
    }

    fn postgres(config: ConnectionConfig) -> ConnectionInput {
        connection(Engine::Postgres, config)
    }

    fn with_value(key: &str, value: FieldValue) -> ConnectionConfig {
        let mut config = server(None);
        config.values.insert(key.to_owned(), value);
        config
    }

    fn saving(config: ConnectionConfig, names: &[&str]) -> ConnectionConfig {
        ConnectionConfig {
            saved_secrets: names.iter().map(|&name| name.to_owned()).collect(),
            ..config
        }
    }

    #[test]
    fn round_trips_every_environment_through_its_name() {
        for environment in Environment::ALL {
            assert_eq!(environment.as_str().parse(), Ok(environment));
        }
    }

    #[test]
    fn serializes_every_environment_as_its_name() {
        for environment in Environment::ALL {
            let json = serde_json::to_string(&environment).unwrap();
            assert_eq!(json, format!("\"{}\"", environment.as_str()));
        }
    }

    #[test]
    fn accepts_a_complete_server_connection() {
        assert_eq!(postgres(server(None)).validate(), Ok(()));
    }

    #[test]
    fn rejects_a_blank_host() {
        let mut config = server(None);
        config.endpoint = Endpoint::Server(ServerEndpoint {
            host: "  ".to_owned(),
            port: 5432,
            ssh: None,
        });

        assert_eq!(
            postgres(config).validate(),
            Err(InvalidConnection::Missing("Host"))
        );
    }

    #[test]
    fn rejects_port_zero() {
        let mut config = server(None);
        config.endpoint = Endpoint::Server(ServerEndpoint {
            host: "localhost".to_owned(),
            port: 0,
            ssh: None,
        });

        assert_eq!(
            postgres(config).validate(),
            Err(InvalidConnection::InvalidPort("Port"))
        );
    }

    #[test]
    fn rejects_a_public_key_tunnel_without_a_key() {
        let config = server(Some(tunnel(SshAuth::PublicKey {
            key_path: String::new(),
        })));

        assert_eq!(
            postgres(config).validate(),
            Err(InvalidConnection::Missing("Private key"))
        );
    }

    #[test]
    fn rejects_a_file_endpoint_for_a_server_engine() {
        let mut config = server(None);
        config.endpoint = Endpoint::File(FileEndpoint {
            path: "shop.sqlite".to_owned(),
        });

        assert!(matches!(
            postgres(config).validate(),
            Err(InvalidConnection::WrongEndpoint {
                expected: "server",
                ..
            })
        ));
    }

    #[test]
    fn accepts_a_file_connection_without_settings() {
        let config = ConnectionConfig {
            endpoint: Endpoint::File(FileEndpoint {
                path: "/data/blog.sqlite".to_owned(),
            }),
            auth_method: None,
            values: BTreeMap::new(),
            saved_secrets: BTreeSet::new(),
        };

        assert_eq!(connection(Engine::Sqlite, config).validate(), Ok(()));
    }

    #[test]
    fn requires_an_authentication_method_when_the_engine_has_some() {
        let mut config = server(None);
        config.auth_method = None;

        assert_eq!(
            postgres(config).validate(),
            Err(InvalidConnection::Missing("Authentication method"))
        );
    }

    #[test]
    fn rejects_an_unknown_authentication_method() {
        let mut config = server(None);
        config.auth_method = Some("kerberos".to_owned());

        assert!(matches!(
            postgres(config).validate(),
            Err(InvalidConnection::UnknownAuthMethod { method, .. }) if method == "kerberos"
        ));
    }

    #[test]
    fn rejects_a_setting_the_engine_does_not_declare() {
        let config = with_value("keyspace", FieldValue::Text("shop".to_owned()));

        assert!(matches!(
            postgres(config).validate(),
            Err(InvalidConnection::UnknownField { key, .. }) if key == "keyspace"
        ));
    }

    #[test]
    fn rejects_a_secret_stored_in_the_settings() {
        let config = with_value("password", FieldValue::Text("hunter2".to_owned()));

        assert_eq!(
            postgres(config).validate(),
            Err(InvalidConnection::SecretInSettings("Password"))
        );
    }

    #[test]
    fn rejects_saving_a_field_that_is_not_a_secret() {
        let config = saving(server(None), &["user"]);

        assert!(matches!(
            postgres(config).validate(),
            Err(InvalidConnection::UnknownSecret { name, .. }) if name == "user"
        ));
    }

    #[test]
    fn saves_the_ssh_secret_of_the_chosen_ssh_method() {
        let password = saving(
            server(Some(tunnel(SshAuth::Password))),
            &["password", SSH_PASSWORD],
        );
        let key = saving(
            server(Some(tunnel(SshAuth::PublicKey {
                key_path: "~/.ssh/id_ed25519".to_owned(),
            }))),
            &[SSH_PASSPHRASE],
        );

        assert_eq!(
            (postgres(password).validate(), postgres(key).validate()),
            (Ok(()), Ok(()))
        );
    }

    #[test]
    fn rejects_saving_an_ssh_secret_the_tunnel_does_not_use() {
        let cases = [
            (None, SSH_PASSWORD),
            (Some(tunnel(SshAuth::Agent)), SSH_PASSWORD),
            (Some(tunnel(SshAuth::Password)), SSH_PASSPHRASE),
            (
                Some(tunnel(SshAuth::PublicKey {
                    key_path: "~/.ssh/id_ed25519".to_owned(),
                })),
                SSH_PASSWORD,
            ),
        ];

        for (ssh, name) in cases {
            let config = saving(server(ssh), &[name]);

            assert!(
                matches!(
                    postgres(config).validate(),
                    Err(InvalidConnection::UnknownSecret { name: rejected, .. }) if rejected == name
                ),
                "{name}"
            );
        }
    }

    #[test]
    fn checks_the_redis_database_index() {
        let config = with_value("database", FieldValue::Number(-1));

        assert_eq!(
            connection(Engine::Redis, config).validate(),
            Err(InvalidConnection::OutOfRange("Database"))
        );
    }

    #[test]
    fn checks_each_value_against_its_field_kind() {
        let options = &[ChoiceOption {
            value: "require",
            label: "Require",
        }];
        let field = |kind| Field {
            key: "setting",
            label: "Setting",
            kind,
            required: true,
            placeholder: None,
            hint: None,
        };
        let text = |value: &str| Some(FieldValue::Text(value.to_owned()));
        let number = FieldKind::Number {
            default: None,
            min: Some(0),
            max: Some(15),
        };
        let choice = FieldKind::Choice {
            default: "require",
            options,
        };
        let cases = [
            (field(FieldKind::Text { default: "" }), text("shop"), Ok(())),
            (
                field(FieldKind::Text { default: "" }),
                text(" "),
                Err(InvalidConnection::Missing("Setting")),
            ),
            (
                field(FieldKind::File),
                None,
                Err(InvalidConnection::Missing("Setting")),
            ),
            (field(number), Some(FieldValue::Number(15)), Ok(())),
            (
                field(number),
                Some(FieldValue::Number(16)),
                Err(InvalidConnection::OutOfRange("Setting")),
            ),
            (
                field(number),
                text("1"),
                Err(InvalidConnection::WrongType("Setting")),
            ),
            (field(choice), text("require"), Ok(())),
            (
                field(choice),
                text("disable"),
                Err(InvalidConnection::UnknownOption("Setting")),
            ),
            (
                field(FieldKind::Toggle { default: false }),
                Some(FieldValue::Bool(true)),
                Ok(()),
            ),
            (field(FieldKind::Secret), None, Ok(())),
        ];

        for (field, value, expected) in cases {
            assert_eq!(
                check_value(&field, value.as_ref()),
                expected,
                "{:?} {value:?}",
                field.kind
            );
        }
    }

    #[test]
    fn asks_for_the_secrets_that_are_not_saved() {
        let saved = server(None);
        let unsaved = saving(server(None), &[]);

        let keys = |config: &ConnectionConfig| -> Vec<_> {
            config
                .unsaved_secrets(Engine::Postgres)
                .iter()
                .map(|field| field.key)
                .collect()
        };

        assert_eq!((keys(&saved), keys(&unsaved)), (vec![], vec!["password"]));
    }

    #[test]
    fn asks_for_the_ssh_secret_that_is_not_saved() {
        let cases = [
            (SshAuth::Password, vec!["password", SSH_PASSWORD]),
            (
                SshAuth::PublicKey {
                    key_path: "~/.ssh/id_ed25519".to_owned(),
                },
                vec!["password", SSH_PASSPHRASE],
            ),
            (SshAuth::Agent, vec!["password"]),
        ];

        for (auth, expected) in cases {
            let config = saving(server(Some(tunnel(auth))), &[]);

            let keys: Vec<_> = config
                .unsaved_secrets(Engine::Postgres)
                .iter()
                .map(|field| field.key)
                .collect();

            assert_eq!(keys, expected);
        }
    }

    #[test]
    fn reads_only_text_values_as_text() {
        let config = with_value("index", FieldValue::Number(3));

        assert_eq!(
            (config.text("database"), config.text("index")),
            (Some("shop"), None)
        );
    }

    #[test]
    fn treats_an_empty_secret_as_none() {
        let secrets = ConnectionSecrets(BTreeMap::from([
            ("password".to_owned(), String::new()),
            (SSH_PASSWORD.to_owned(), "ssh-secret".to_owned()),
        ]));

        assert_eq!(
            (secrets.get("password"), secrets.get(SSH_PASSWORD)),
            (None, Some("ssh-secret"))
        );
    }

    #[test]
    fn serializes_the_config_with_tags_and_camel_case_keys() {
        let mut config = saving(
            server(Some(tunnel(SshAuth::PublicKey {
                key_path: "~/.ssh/id_ed25519".to_owned(),
            }))),
            &[SSH_PASSPHRASE, "password"],
        );
        config
            .values
            .insert("index".to_owned(), FieldValue::Number(3));

        let json = serde_json::to_value(&config).unwrap();

        assert_eq!(
            json,
            serde_json::json!({
                "endpoint": {
                    "kind": "server",
                    "host": "localhost",
                    "port": 5432,
                    "ssh": {
                        "host": "bastion.example.com",
                        "port": 22,
                        "username": "deploy",
                        "auth": { "method": "publicKey", "keyPath": "~/.ssh/id_ed25519" }
                    }
                },
                "authMethod": "password",
                "values": { "database": "shop", "index": 3, "user": "dbrew" },
                "savedSecrets": ["password", "ssh-passphrase"]
            })
        );
    }
}
