use dbrew_core::{Connection, ConnectionGroup, ConnectionInput, ConnectionSecrets};
use dbrew_drivers::Sessions;
use dbrew_store::Store;
use tauri::State;

use crate::commands::error::CommandError;

#[tauri::command]
pub async fn list_connections(store: State<'_, Store>) -> Result<Vec<Connection>, CommandError> {
    Ok(store.list_connections().await?)
}

#[tauri::command]
pub async fn create_connection(
    store: State<'_, Store>,
    connection: ConnectionInput,
    secrets: ConnectionSecrets,
) -> Result<Connection, CommandError> {
    Ok(store.create_connection(&connection, &secrets).await?)
}

#[tauri::command]
pub async fn update_connection(
    store: State<'_, Store>,
    id: String,
    connection: ConnectionInput,
    secrets: ConnectionSecrets,
) -> Result<Connection, CommandError> {
    Ok(store.update_connection(&id, &connection, &secrets).await?)
}

#[tauri::command]
pub async fn delete_connection(
    store: State<'_, Store>,
    sessions: State<'_, Sessions>,
    id: String,
) -> Result<(), CommandError> {
    sessions.close(&id).await;
    Ok(store.delete_connection(&id).await?)
}

#[tauri::command]
pub async fn arrange_connections(
    store: State<'_, Store>,
    groups: Vec<ConnectionGroup>,
) -> Result<(), CommandError> {
    Ok(store.arrange_connections(&groups).await?)
}
