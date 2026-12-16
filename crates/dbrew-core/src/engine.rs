use std::str::FromStr;

use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Engine {
    Postgres,
    Mysql,
    Sqlite,
    Redis,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct EngineSpec {
    pub label: &'static str,
    pub endpoint: EndpointKind,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum EndpointKind {
    Server(ServerDefaults),
    File,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
pub struct ServerDefaults {
    pub port: u16,
    pub username: &'static str,
    pub database: &'static str,
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
#[error("unknown engine {0:?}")]
pub struct UnknownEngine(pub String);

impl Engine {
    pub const ALL: [Engine; 4] = [
        Engine::Postgres,
        Engine::Mysql,
        Engine::Sqlite,
        Engine::Redis,
    ];

    pub const fn spec(self) -> EngineSpec {
        match self {
            Engine::Postgres => EngineSpec {
                label: "PostgreSQL",
                endpoint: EndpointKind::Server(ServerDefaults {
                    port: 5432,
                    username: "postgres",
                    database: "postgres",
                }),
            },
            Engine::Mysql => EngineSpec {
                label: "MySQL",
                endpoint: EndpointKind::Server(ServerDefaults {
                    port: 3306,
                    username: "root",
                    database: "",
                }),
            },
            Engine::Sqlite => EngineSpec {
                label: "SQLite",
                endpoint: EndpointKind::File,
            },
            Engine::Redis => EngineSpec {
                label: "Redis",
                endpoint: EndpointKind::Server(ServerDefaults {
                    port: 6379,
                    username: "",
                    database: "0",
                }),
            },
        }
    }

    pub const fn as_str(self) -> &'static str {
        match self {
            Engine::Postgres => "postgres",
            Engine::Mysql => "mysql",
            Engine::Sqlite => "sqlite",
            Engine::Redis => "redis",
        }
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
    use super::*;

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
        let labels: std::collections::HashSet<_> = Engine::ALL
            .iter()
            .map(|engine| engine.spec().label)
            .collect();

        assert_eq!(labels.len(), Engine::ALL.len());
        assert!(labels.iter().all(|label| !label.is_empty()));
    }
}
