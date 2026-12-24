use std::collections::{BTreeMap, BTreeSet};

use dbrew_core::{
    AiAccess, Connection, ConnectionConfig, ConnectionInput, Endpoint, EndpointSpec, Engine,
    Environment, FieldKind, FieldValue, FileEndpoint, InvalidConnection, McpFieldChange, Project,
    ServerEndpoint, SshAuth, SshTunnel,
};
use rmcp::schemars::{self, JsonSchema};
use serde::Deserialize;

/// What an AI client passes to clear a field: a client that sends `null` for every field it
/// leaves out must not clear them all.
pub(crate) const NONE: &str = "none";

const DEFAULT_SSH_PORT: u16 = 22;

/// The settings of a connection as an AI client gives them. There is no field for a password.
#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct ConnectionFields {
    /// The name shown in DBrew, for example "Shop Dev". When left out, DBrew shows the database,
    /// the host or the file.
    pub name: Option<String>,
    /// The id of a project from list_projects, or "none" to keep the connection out of a project.
    pub project: Option<String>,
    /// Production connections are marked red, and the user approves every change on them.
    pub environment: Option<EnvironmentParam>,
    /// The database server. Behind an SSH tunnel: its address as the SSH server sees it.
    pub host: Option<String>,
    /// Leave out for the default port of the engine.
    pub port: Option<u16>,
    /// The full path of the database file, for an engine that is a file. It must exist.
    pub file: Option<String>,
    #[serde(default)]
    #[schemars(
        with = "BTreeMap<String, serde_json::Value>",
        description = settings_help()
    )]
    pub settings: BTreeMap<String, FieldValue>,
    /// Connect through an SSH tunnel.
    pub ssh: Option<SshParams>,
}

#[derive(Debug, Clone, Copy, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum EnvironmentParam {
    Development,
    Testing,
    Production,
    None,
}

#[derive(Debug, Deserialize, JsonSchema)]
pub struct SshParams {
    pub host: String,
    /// 22 when left out.
    pub port: Option<u16>,
    pub user: String,
    pub auth: SshAuthParam,
    /// The path of the private key file, for "key".
    pub key_file: Option<String>,
}

#[derive(Debug, Clone, Copy, Deserialize, JsonSchema)]
#[serde(rename_all = "lowercase")]
pub enum SshAuthParam {
    Password,
    Key,
    Agent,
}

impl From<EnvironmentParam> for Option<Environment> {
    fn from(environment: EnvironmentParam) -> Self {
        match environment {
            EnvironmentParam::Development => Some(Environment::Development),
            EnvironmentParam::Testing => Some(Environment::Testing),
            EnvironmentParam::Production => Some(Environment::Production),
            EnvironmentParam::None => None,
        }
    }
}

impl From<SshParams> for SshTunnel {
    fn from(ssh: SshParams) -> Self {
        SshTunnel {
            host: ssh.host,
            port: ssh.port.unwrap_or(DEFAULT_SSH_PORT),
            username: ssh.user,
            auth: match ssh.auth {
                SshAuthParam::Password => SshAuth::Password,
                SshAuthParam::Key => SshAuth::PublicKey {
                    key_path: ssh.key_file.unwrap_or_default(),
                },
                SshAuthParam::Agent => SshAuth::Agent,
            },
        }
    }
}

fn available_engines() -> impl Iterator<Item = Engine> {
    Engine::ALL
        .into_iter()
        .filter(|engine| !engine.spec().coming_soon)
}

pub(crate) fn engine_ids() -> Vec<&'static str> {
    available_engines().map(Engine::as_str).collect()
}

pub(crate) fn find_engine(id: &str) -> Option<Engine> {
    available_engines().find(|engine| engine.as_str() == id)
}

fn settings_help() -> String {
    let engines: Vec<String> = available_engines()
        .map(|engine| {
            let keys: Vec<&str> = engine
                .spec()
                .all_fields()
                .filter(|field| field.kind != FieldKind::Secret)
                .map(|field| field.key)
                .collect();
            let keys = if keys.is_empty() {
                NONE.to_owned()
            } else {
                keys.join(", ")
            };
            format!("{}: {keys}", engine.as_str())
        })
        .collect();
    format!(
        "The other settings, by key. Per engine: {}. Never a password: the user types it in DBrew.",
        engines.join("; ")
    )
}

fn secret_names(input: &ConnectionInput) -> BTreeSet<String> {
    input
        .config
        .secret_fields(input.engine)
        .iter()
        .map(|field| field.key.to_owned())
        .collect()
}

pub(crate) fn new_connection(
    engine: Engine,
    fields: ConnectionFields,
) -> Result<ConnectionInput, InvalidConnection> {
    let spec = engine.spec();
    let mut input = ConnectionInput {
        project_id: None,
        name: None,
        engine,
        environment: None,
        ai_access: AiAccess::default(),
        config: ConnectionConfig {
            endpoint: match spec.endpoint {
                EndpointSpec::Server { default_port } => Endpoint::Server(ServerEndpoint {
                    host: String::new(),
                    port: default_port,
                    ssh: None,
                }),
                EndpointSpec::File => Endpoint::File(FileEndpoint {
                    path: String::new(),
                }),
            },
            auth_method: spec.auth_methods.first().map(|method| method.id.to_owned()),
            values: BTreeMap::new(),
            saved_secrets: BTreeSet::new(),
        },
    };
    input.config.saved_secrets = secret_names(&input);
    apply(fields, &mut input)?;
    Ok(input)
}

pub(crate) fn edited_connection(
    connection: &Connection,
    fields: ConnectionFields,
    remove_ssh: bool,
) -> Result<ConnectionInput, InvalidConnection> {
    let mut input = as_input(connection);
    if remove_ssh && let Endpoint::Server(server) = &mut input.config.endpoint {
        server.ssh = None;
    }
    apply(fields, &mut input)?;
    Ok(input)
}

pub(crate) fn as_input(connection: &Connection) -> ConnectionInput {
    let Connection {
        id: _,
        project_id,
        name,
        engine,
        environment,
        ai_access,
        config,
    } = connection.clone();
    ConnectionInput {
        project_id,
        name,
        engine,
        environment,
        ai_access,
        config,
    }
}

fn apply(fields: ConnectionFields, input: &mut ConnectionInput) -> Result<(), InvalidConnection> {
    let known_secrets = secret_names(input);
    if let Some(name) = fields.name {
        input.name = Some(name);
    }
    if let Some(project) = fields.project {
        input.project_id = (project != NONE).then_some(project);
    }
    if let Some(environment) = fields.environment {
        input.environment = environment.into();
    }

    let engine = input.engine.spec().label;
    match &mut input.config.endpoint {
        Endpoint::Server(server) => {
            if fields.file.is_some() {
                return Err(InvalidConnection::WrongEndpoint {
                    engine,
                    expected: "server",
                });
            }
            if let Some(host) = fields.host {
                server.host = host;
            }
            if let Some(port) = fields.port {
                server.port = port;
            }
            if let Some(ssh) = fields.ssh {
                server.ssh = Some(ssh.into());
            }
        }
        Endpoint::File(file) => {
            if fields.host.is_some() || fields.port.is_some() || fields.ssh.is_some() {
                return Err(InvalidConnection::WrongEndpoint {
                    engine,
                    expected: "file",
                });
            }
            if let Some(path) = fields.file {
                file.path = path;
            }
        }
    }
    input.config.values.extend(fields.settings);

    // A secret the change brings in is saved by default, as in the form. One that was there
    // already stays as the user chose.
    let saved = secret_names(input)
        .into_iter()
        .filter(|name| !known_secrets.contains(name) || input.config.saved_secrets.contains(name))
        .collect();
    input.config.saved_secrets = saved;
    input.validate()
}

/// What an edit changes, field by field, for the user to check. A tunnel has a line of its own:
/// the form shows it on another tab.
pub(crate) fn changes(
    before: &ConnectionInput,
    after: &ConnectionInput,
    projects: &[Project],
) -> Vec<McpFieldChange> {
    shown_fields(before, projects)
        .into_iter()
        .zip(shown_fields(after, projects))
        .filter(|((_, before), (_, after))| before != after)
        .map(|((label, before), (_, after))| McpFieldChange {
            label: label.to_owned(),
            before,
            after,
        })
        .collect()
}

fn shown_fields(
    input: &ConnectionInput,
    projects: &[Project],
) -> Vec<(&'static str, Option<String>)> {
    let project = projects
        .iter()
        .find(|project| Some(&project.id) == input.project_id.as_ref())
        .map(|project| project.name.clone());
    let environment = input.environment.map(|entry| entry.as_str().to_owned());
    let mut shown = vec![
        ("Name", input.name.clone()),
        ("Project", project),
        ("Environment", environment),
    ];
    match &input.config.endpoint {
        Endpoint::Server(server) => shown.extend([
            ("Host", Some(server.host.clone())),
            ("Port", Some(server.port.to_string())),
            ("SSH Tunnel", server.ssh.as_ref().map(tunnel_text)),
        ]),
        Endpoint::File(file) => shown.push(("File Path", Some(file.path.clone()))),
    }
    let settings = input
        .engine
        .spec()
        .all_fields()
        .filter(|field| field.kind != FieldKind::Secret)
        .map(|field| {
            let value = input.config.values.get(field.key).map(value_text);
            (field.label, value.filter(|value| !value.is_empty()))
        });
    shown.extend(settings);
    shown
}

fn tunnel_text(ssh: &SshTunnel) -> String {
    let auth = match &ssh.auth {
        SshAuth::Password => "password",
        SshAuth::PublicKey { key_path } => key_path,
        SshAuth::Agent => "agent",
    };
    format!("{}@{}:{} ({auth})", ssh.username, ssh.host, ssh.port)
}

fn value_text(value: &FieldValue) -> String {
    match value {
        FieldValue::Bool(value) => value.to_string(),
        FieldValue::Number(value) => value.to_string(),
        FieldValue::Text(value) => value.clone(),
    }
}

#[cfg(test)]
mod tests {
    use dbrew_core::SSH_PASSWORD;

    use super::*;

    fn server(host: &str) -> ConnectionFields {
        ConnectionFields {
            host: Some(host.to_owned()),
            ..ConnectionFields::default()
        }
    }

    fn ssh(auth: SshAuthParam, key_file: Option<&str>) -> SshParams {
        SshParams {
            host: "bastion.internal".to_owned(),
            port: None,
            user: "deploy".to_owned(),
            auth,
            key_file: key_file.map(str::to_owned),
        }
    }

    /// A saved connection whose password is asked for on every connect.
    fn shop() -> Connection {
        let mut input = new_connection(Engine::Postgres, server("db.internal")).unwrap();
        input.config.saved_secrets.clear();
        Connection {
            id: "c1".to_owned(),
            project_id: Some("p1".to_owned()),
            name: Some("Shop".to_owned()),
            engine: input.engine,
            environment: Some(Environment::Production),
            ai_access: AiAccess::None,
            config: input.config,
        }
    }

    fn saved(input: &ConnectionInput) -> Vec<&str> {
        input
            .config
            .saved_secrets
            .iter()
            .map(String::as_str)
            .collect()
    }

    #[test]
    fn fills_in_the_default_port_of_the_engine() {
        let input = new_connection(Engine::Mysql, server("db.internal")).unwrap();

        assert_eq!(
            input.config.endpoint,
            Endpoint::Server(ServerEndpoint {
                host: "db.internal".to_owned(),
                port: 3306,
                ssh: None
            })
        );
    }

    #[test]
    fn a_new_connection_never_gets_more_than_the_default_access() {
        let input = new_connection(Engine::Postgres, server("db.internal")).unwrap();

        assert_eq!(input.ai_access, AiAccess::Read);
    }

    #[test]
    fn a_new_connection_saves_its_passwords_like_the_form_does() {
        let fields = ConnectionFields {
            ssh: Some(ssh(SshAuthParam::Password, None)),
            ..server("db.internal")
        };

        let input = new_connection(Engine::Postgres, fields).unwrap();

        assert_eq!(saved(&input), ["password", SSH_PASSWORD]);
    }

    #[test]
    fn takes_a_file_for_a_file_engine() {
        let fields = ConnectionFields {
            file: Some("/data/blog.sqlite".to_owned()),
            ..ConnectionFields::default()
        };

        let input = new_connection(Engine::Sqlite, fields).unwrap();

        assert_eq!(
            input.config.endpoint,
            Endpoint::File(FileEndpoint {
                path: "/data/blog.sqlite".to_owned()
            })
        );
    }

    #[test]
    fn refuses_what_cannot_be_saved() {
        let cases = [
            (Engine::Postgres, server(""), "Host is required"),
            (
                Engine::Sqlite,
                server("db.internal"),
                "SQLite needs a file connection",
            ),
            (
                Engine::Postgres,
                ConnectionFields {
                    file: Some("/data/blog.sqlite".to_owned()),
                    ..server("db.internal")
                },
                "PostgreSQL needs a server connection",
            ),
            (
                Engine::Postgres,
                ConnectionFields {
                    ssh: Some(ssh(SshAuthParam::Key, None)),
                    ..server("db.internal")
                },
                "Private key is required",
            ),
            (
                Engine::Postgres,
                ConnectionFields {
                    settings: BTreeMap::from([(
                        "password".to_owned(),
                        FieldValue::Text("hunter2".to_owned()),
                    )]),
                    ..server("db.internal")
                },
                "Password is a secret and cannot be stored in the settings",
            ),
        ];
        for (engine, fields, message) in cases {
            let error = new_connection(engine, fields).unwrap_err();

            assert_eq!(error.to_string(), message);
        }
    }

    #[test]
    fn an_edit_keeps_everything_it_does_not_name() {
        let edited = edited_connection(&shop(), server("db2.internal"), false).unwrap();

        let mut expected = as_input(&shop());
        expected.config.endpoint = Endpoint::Server(ServerEndpoint {
            host: "db2.internal".to_owned(),
            port: 5432,
            ssh: None,
        });
        assert_eq!(edited, expected);
    }

    #[test]
    fn an_edit_takes_a_connection_out_of_its_project() {
        let fields = ConnectionFields {
            project: Some(NONE.to_owned()),
            ..ConnectionFields::default()
        };

        let edited = edited_connection(&shop(), fields, false).unwrap();

        assert_eq!(edited.project_id, None);
    }

    #[test]
    fn an_edit_leaves_the_saved_choice_of_a_password_alone() {
        let fields = ConnectionFields {
            ssh: Some(ssh(SshAuthParam::Password, None)),
            ..ConnectionFields::default()
        };

        let edited = edited_connection(&shop(), fields, false).unwrap();

        assert_eq!(saved(&edited), [SSH_PASSWORD]);
    }

    #[test]
    fn an_edit_removes_the_tunnel_and_its_password() {
        let mut connection = shop();
        connection.config = edited_connection(
            &connection,
            ConnectionFields {
                ssh: Some(ssh(SshAuthParam::Password, None)),
                ..ConnectionFields::default()
            },
            false,
        )
        .unwrap()
        .config;

        let edited = edited_connection(&connection, ConnectionFields::default(), true).unwrap();

        assert_eq!(edited, as_input(&shop()));
    }

    #[test]
    fn lists_what_an_edit_changes() {
        let project = Project {
            id: "p1".to_owned(),
            name: "Webshop".to_owned(),
            url: None,
            icon: None,
        };
        let fields = ConnectionFields {
            project: Some(NONE.to_owned()),
            environment: Some(EnvironmentParam::None),
            ssh: Some(ssh(SshAuthParam::Key, Some("~/.ssh/id"))),
            settings: BTreeMap::from([("user".to_owned(), FieldValue::Text("app".to_owned()))]),
            ..ConnectionFields::default()
        };
        let edited = edited_connection(&shop(), fields, false).unwrap();

        let changes = changes(&as_input(&shop()), &edited, &[project]);

        let changes: Vec<_> = changes
            .iter()
            .map(|change| {
                (
                    change.label.as_str(),
                    change.before.as_deref(),
                    change.after.as_deref(),
                )
            })
            .collect();
        assert_eq!(
            changes,
            [
                ("Project", Some("Webshop"), None),
                ("Environment", Some("production"), None),
                (
                    "SSH Tunnel",
                    None,
                    Some("deploy@bastion.internal:22 (~/.ssh/id)")
                ),
                ("User", None, Some("app")),
            ]
        );
    }

    #[test]
    fn offers_only_engines_that_work() {
        assert_eq!(
            (find_engine("redis"), find_engine("postgres")),
            (None, Some(Engine::Postgres))
        );
    }

    #[test]
    fn names_the_settings_of_every_engine_but_no_secret() {
        let help = settings_help();

        assert!(
            help.contains("postgres: database, user;") && help.contains("sqlite: none"),
            "{help}"
        );
    }
}
