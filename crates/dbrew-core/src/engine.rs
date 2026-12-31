use std::str::FromStr;

use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Engine {
    Postgres,
    Mysql,
    Mariadb,
    Sqlite,
    Redis,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct EngineSpec {
    pub label: &'static str,
    pub endpoint: EndpointSpec,
    pub fields: &'static [Field],
    pub auth_methods: &'static [AuthMethod],
    /// The user can create a database on the server of a connection.
    pub creates_databases: bool,
    /// The server has users with permissions of their own.
    pub manages_users: bool,
    pub language: QueryLanguage,
    pub coming_soon: bool,
}

/// What the user writes in a query tab. An engine with SQL has tables, the others have keys.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum QueryLanguage {
    Sql,
    /// Redis commands, one per line.
    Redis,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
pub struct EngineInfo {
    pub id: Engine,
    #[serde(flatten)]
    pub spec: EngineSpec,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum EndpointSpec {
    #[serde(rename_all = "camelCase")]
    Server {
        default_port: u16,
    },
    File,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AuthMethod {
    pub id: &'static str,
    pub label: &'static str,
    pub fields: &'static [Field],
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Field {
    pub key: &'static str,
    pub label: &'static str,
    pub kind: FieldKind,
    pub required: bool,
    pub placeholder: Option<&'static str>,
    pub hint: Option<&'static str>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum FieldKind {
    Text {
        default: &'static str,
    },
    Number {
        default: Option<i32>,
        min: Option<i32>,
        max: Option<i32>,
    },
    Secret,
    Choice {
        default: &'static str,
        options: &'static [ChoiceOption],
    },
    Toggle {
        default: bool,
    },
    File,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
pub struct ChoiceOption {
    pub value: &'static str,
    pub label: &'static str,
}

impl Field {
    pub(crate) const fn new(key: &'static str, label: &'static str, kind: FieldKind) -> Self {
        Self {
            key,
            label,
            kind,
            required: false,
            placeholder: None,
            hint: None,
        }
    }

    const fn hint(self, hint: &'static str) -> Self {
        Self {
            hint: Some(hint),
            ..self
        }
    }
}

const fn text(key: &'static str, label: &'static str, default: &'static str) -> Field {
    Field::new(key, label, FieldKind::Text { default })
}

const PASSWORD: Field = Field::new("password", "Password", FieldKind::Secret);

const POSTGRES: EngineSpec = EngineSpec {
    label: "PostgreSQL",
    endpoint: EndpointSpec::Server { default_port: 5432 },
    fields: &[text("database", "Database", "postgres")],
    auth_methods: &[AuthMethod {
        id: "password",
        label: "Password",
        fields: &[text("user", "User", "postgres"), PASSWORD],
    }],
    creates_databases: true,
    manages_users: true,
    language: QueryLanguage::Sql,
    coming_soon: false,
};

const MYSQL: EngineSpec = EngineSpec {
    label: "MySQL",
    endpoint: EndpointSpec::Server { default_port: 3306 },
    fields: &[text("database", "Database", "").hint("Optional. Leave empty to see every database.")],
    auth_methods: &[AuthMethod {
        id: "password",
        label: "Password",
        fields: &[text("user", "User", "root"), PASSWORD],
    }],
    creates_databases: true,
    manages_users: true,
    language: QueryLanguage::Sql,
    coming_soon: false,
};

const MARIADB: EngineSpec = EngineSpec {
    label: "MariaDB",
    ..MYSQL
};

const SQLITE: EngineSpec = EngineSpec {
    label: "SQLite",
    endpoint: EndpointSpec::File,
    fields: &[],
    auth_methods: &[],
    creates_databases: false,
    manages_users: false,
    language: QueryLanguage::Sql,
    coming_soon: false,
};

const REDIS: EngineSpec = EngineSpec {
    label: "Redis",
    endpoint: EndpointSpec::Server { default_port: 6379 },
    fields: &[
        Field::new(
            "database",
            "Database",
            FieldKind::Number {
                default: Some(0),
                min: Some(0),
                max: None,
            },
        )
        .hint("The database index, 0 to 15 on a default server."),
        Field::new("tls", "TLS", FieldKind::Toggle { default: false })
            .hint("Encrypts the connection. Most hosted Redis services need it."),
        Field::new(
            "verifyCertificate",
            "Verify Certificate",
            FieldKind::Toggle { default: true },
        )
        .hint(
            "With TLS: turn it off for a server you trust whose certificate is expired or self-signed.",
        ),
    ],
    auth_methods: &[AuthMethod {
        id: "password",
        label: "Password",
        fields: &[
            text("user", "User", "").hint("Only for ACL users (Redis 6 and later)."),
            PASSWORD,
        ],
    }],
    creates_databases: false,
    manages_users: false,
    language: QueryLanguage::Redis,
    coming_soon: false,
};

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
#[error("unknown engine {0:?}")]
pub struct UnknownEngine(pub String);

impl Engine {
    pub const ALL: [Engine; 5] = [
        Engine::Postgres,
        Engine::Mysql,
        Engine::Mariadb,
        Engine::Sqlite,
        Engine::Redis,
    ];

    pub const fn spec(self) -> EngineSpec {
        match self {
            Engine::Postgres => POSTGRES,
            Engine::Mysql => MYSQL,
            Engine::Mariadb => MARIADB,
            Engine::Sqlite => SQLITE,
            Engine::Redis => REDIS,
        }
    }

    pub const fn info(self) -> EngineInfo {
        EngineInfo {
            id: self,
            spec: self.spec(),
        }
    }

    pub const fn as_str(self) -> &'static str {
        match self {
            Engine::Postgres => "postgres",
            Engine::Mysql => "mysql",
            Engine::Mariadb => "mariadb",
            Engine::Sqlite => "sqlite",
            Engine::Redis => "redis",
        }
    }
}

impl EngineSpec {
    pub fn auth_method(self, id: &str) -> Option<&'static AuthMethod> {
        self.auth_methods.iter().find(|method| method.id == id)
    }

    /// Every field the engine declares, including the fields of all its auth methods.
    pub fn all_fields(self) -> impl Iterator<Item = &'static Field> {
        self.fields
            .iter()
            .chain(self.auth_methods.iter().flat_map(|method| method.fields))
    }
}

impl FromStr for Engine {
    type Err = UnknownEngine;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        Engine::ALL
            .into_iter()
            .find(|engine| engine.as_str() == value)
            .ok_or_else(|| UnknownEngine(value.to_owned()))
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use super::*;

    fn is_identifier(key: &str) -> bool {
        key.starts_with(|first: char| first.is_ascii_lowercase())
            && key.chars().all(|char| char.is_ascii_alphanumeric())
    }

    #[test]
    fn serializes_as_lowercase_id() {
        let json = serde_json::to_string(&Engine::Postgres).unwrap();
        assert_eq!(json, "\"postgres\"");
    }

    #[test]
    fn round_trips_every_engine_through_its_id() {
        for engine in Engine::ALL {
            assert_eq!(engine.as_str().parse(), Ok(engine));
        }
    }

    #[test]
    fn uses_the_serialized_id_as_its_name() {
        for engine in Engine::ALL {
            let json = serde_json::to_string(&engine).unwrap();
            assert_eq!(json, format!("\"{}\"", engine.as_str()));
        }
    }

    #[test]
    fn every_engine_has_a_unique_label() {
        let labels: HashSet<_> = Engine::ALL
            .iter()
            .map(|engine| engine.spec().label)
            .collect();

        assert_eq!(labels.len(), Engine::ALL.len());
        assert!(labels.iter().all(|label| !label.is_empty()));
    }

    #[test]
    fn field_keys_are_unique_camel_case_identifiers_per_engine() {
        for engine in Engine::ALL {
            let keys: Vec<_> = engine.spec().all_fields().map(|field| field.key).collect();
            let unique: HashSet<_> = keys.iter().collect();

            assert_eq!(unique.len(), keys.len(), "{engine:?} repeats a field key");
            assert!(keys.iter().all(|key| is_identifier(key)), "{keys:?}");
        }
    }

    #[test]
    fn auth_method_ids_are_unique_per_engine() {
        for engine in Engine::ALL {
            let methods = engine.spec().auth_methods;
            let ids: HashSet<_> = methods.iter().map(|method| method.id).collect();

            assert_eq!(ids.len(), methods.len(), "{engine:?}");
        }
    }

    #[test]
    fn field_defaults_fit_their_own_rules() {
        for field in Engine::ALL
            .iter()
            .flat_map(|engine| engine.spec().all_fields())
        {
            match field.kind {
                FieldKind::Number { default, min, max } => {
                    let fits = default.is_none_or(|value| {
                        min.is_none_or(|min| value >= min) && max.is_none_or(|max| value <= max)
                    });
                    assert!(fits, "{}", field.key);
                }
                FieldKind::Choice { default, options } => {
                    assert!(options.iter().any(|option| option.value == default));
                }
                _ => {}
            }
        }
    }

    #[test]
    fn serializes_the_engine_info_for_the_ui() {
        let json = serde_json::to_value(Engine::Redis.info()).unwrap();

        assert_eq!(
            json,
            serde_json::json!({
                "id": "redis",
                "label": "Redis",
                "endpoint": { "kind": "server", "defaultPort": 6379 },
                "fields": [{
                    "key": "database",
                    "label": "Database",
                    "kind": { "type": "number", "default": 0, "min": 0, "max": null },
                    "required": false,
                    "placeholder": null,
                    "hint": "The database index, 0 to 15 on a default server."
                }, {
                    "key": "tls",
                    "label": "TLS",
                    "kind": { "type": "toggle", "default": false },
                    "required": false,
                    "placeholder": null,
                    "hint": "Encrypts the connection. Most hosted Redis services need it."
                }, {
                    "key": "verifyCertificate",
                    "label": "Verify Certificate",
                    "kind": { "type": "toggle", "default": true },
                    "required": false,
                    "placeholder": null,
                    "hint": "With TLS: turn it off for a server you trust whose certificate is expired or self-signed."
                }],
                "authMethods": [{
                    "id": "password",
                    "label": "Password",
                    "fields": [
                        {
                            "key": "user",
                            "label": "User",
                            "kind": { "type": "text", "default": "" },
                            "required": false,
                            "placeholder": null,
                            "hint": "Only for ACL users (Redis 6 and later)."
                        },
                        {
                            "key": "password",
                            "label": "Password",
                            "kind": { "type": "secret" },
                            "required": false,
                            "placeholder": null,
                            "hint": null
                        }
                    ]
                }],
                "createsDatabases": false,
                "managesUsers": false,
                "language": "redis",
                "comingSoon": false
            })
        );
    }
}
