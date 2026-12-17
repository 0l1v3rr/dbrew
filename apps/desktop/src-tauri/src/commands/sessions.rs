use dbrew_core::{ConnectionInput, ConnectionSecrets, ConnectionTest, Field, SchemaNode};
use dbrew_drivers::Sessions;
use dbrew_store::Store;
use serde::Serialize;
use specta::Type;
use tauri::State;

use crate::commands::error::CommandError;

#[derive(Debug, Serialize, Type)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum OpenOutcome {
    Connected,
    /// The connection has secrets that are not saved: ask for them and open it again.
    SecretsNeeded {
        fields: Vec<Field>,
    },
}

/// Tests the settings as they are in the dialog. `id` is the connection being edited: a secret
/// left empty then falls back to the saved one.
#[tauri::command]
pub async fn test_connection(
    store: State<'_, Store>,
    id: Option<String>,
    connection: ConnectionInput,
    secrets: ConnectionSecrets,
) -> Result<ConnectionTest, CommandError> {
    connection.validate()?;
    let secrets = store
        .connection_secrets(id.as_deref(), &connection.config, secrets)
        .await?;
    Ok(dbrew_drivers::test(connection.engine, &connection.config, &secrets).await?)
}

#[tauri::command]
pub async fn open_connection(
    store: State<'_, Store>,
    sessions: State<'_, Sessions>,
    id: String,
    secrets: Option<ConnectionSecrets>,
) -> Result<OpenOutcome, CommandError> {
    let connection = store.connection(&id).await?;
    let unsaved = connection.config.unsaved_secrets(connection.engine);
    if secrets.is_none() && !unsaved.is_empty() {
        return Ok(OpenOutcome::SecretsNeeded { fields: unsaved });
    }
    let secrets = store
        .connection_secrets(Some(&id), &connection.config, secrets.unwrap_or_default())
        .await?;
    sessions.open(&connection, &secrets).await?;
    store.set_connection_open(&id, true).await?;
    Ok(OpenOutcome::Connected)
}

#[tauri::command]
pub async fn close_connection(
    store: State<'_, Store>,
    sessions: State<'_, Sessions>,
    id: String,
) -> Result<(), CommandError> {
    sessions.close(&id).await;
    Ok(store.set_connection_open(&id, false).await?)
}

#[tauri::command]
pub async fn load_schema(
    sessions: State<'_, Sessions>,
    id: String,
) -> Result<Vec<SchemaNode>, CommandError> {
    Ok(sessions.schema(&id).await?)
}

#[tauri::command]
pub async fn connections_to_reconnect(
    store: State<'_, Store>,
) -> Result<Vec<String>, CommandError> {
    Ok(store.connections_to_reconnect().await?)
}
