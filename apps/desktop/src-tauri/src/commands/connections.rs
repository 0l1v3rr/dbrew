use dbrew_core::{AiAccess, Connection, ConnectionGroup, ConnectionInput, ConnectionSecrets};
use dbrew_drivers::Sessions;
use dbrew_mcp::McpService;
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
    mcp: State<'_, McpService>,
    id: String,
) -> Result<(), CommandError> {
    sessions.close(&id).await;
    mcp.mcp().close(&id).await;
    Ok(store.delete_connection(&id).await?)
}

#[tauri::command]
pub async fn set_connection_ai_access(
    store: State<'_, Store>,
    id: String,
    access: AiAccess,
) -> Result<(), CommandError> {
    Ok(store.set_connection_ai_access(&id, access).await?)
}

#[tauri::command]
pub async fn arrange_connections(
    store: State<'_, Store>,
    groups: Vec<ConnectionGroup>,
) -> Result<(), CommandError> {
    Ok(store.arrange_connections(&groups).await?)
}
