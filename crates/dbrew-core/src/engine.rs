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
}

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
            },
            Engine::Mysql => EngineSpec { label: "MySQL" },
            Engine::Sqlite => EngineSpec { label: "SQLite" },
            Engine::Redis => EngineSpec { label: "Redis" },
        }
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
    fn every_engine_has_a_unique_label() {
        let labels: std::collections::HashSet<_> = Engine::ALL
            .iter()
            .map(|engine| engine.spec().label)
            .collect();

        assert_eq!(labels.len(), Engine::ALL.len());
        assert!(labels.iter().all(|label| !label.is_empty()));
    }
}
