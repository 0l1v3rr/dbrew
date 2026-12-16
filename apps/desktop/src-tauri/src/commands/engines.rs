use dbrew_core::{EndpointKind, Engine};
use serde::Serialize;
use specta::Type;

#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct EngineInfo {
    id: Engine,
    label: &'static str,
    endpoint: EndpointKind,
}

#[tauri::command]
pub fn list_engines() -> Vec<EngineInfo> {
    Engine::ALL
        .into_iter()
        .map(|engine| EngineInfo {
            id: engine,
            label: engine.spec().label,
            endpoint: engine.spec().endpoint,
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lists_every_engine_once_with_its_spec() {
        let engines = list_engines();

        assert_eq!(engines.len(), Engine::ALL.len());
        assert!(
            engines
                .iter()
                .zip(Engine::ALL)
                .all(|(info, engine)| info.id == engine && info.label == engine.spec().label)
        );
    }

    #[test]
    fn serializes_with_camel_case_keys_and_lowercase_ids() {
        let json = serde_json::to_value(&list_engines()[0]).unwrap();

        assert_eq!(
            json,
            serde_json::json!({
                "id": "postgres",
                "label": "PostgreSQL",
                "endpoint": {
                    "kind": "server",
                    "port": 5432,
                    "username": "postgres",
                    "database": "postgres"
                }
            })
        );
    }
}
