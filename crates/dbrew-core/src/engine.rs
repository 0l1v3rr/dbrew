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

impl Engine {
    pub const ALL: [Engine; 4] = [
        Engine::Postgres,
        Engine::Mysql,
        Engine::Sqlite,
        Engine::Redis,
    ];

    pub fn label(self) -> &'static str {
        match self {
            Engine::Postgres => "PostgreSQL",
            Engine::Mysql => "MySQL",
            Engine::Sqlite => "SQLite",
            Engine::Redis => "Redis",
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
    fn every_engine_has_a_label() {
        for engine in Engine::ALL {
            assert!(!engine.label().is_empty());
        }
    }
}
