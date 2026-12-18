use dbrew_core::{McpApproval, McpLogEntry, McpSettings, McpStatus};
use dbrew_mcp::McpService;
use dbrew_store::Store;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::State;
use tauri_specta::Event;

use crate::commands::error::CommandError;

const LOG_ROWS: u32 = 200;

/// The changes that wait for approval are no longer the ones the UI knows: it asks for the list.
#[derive(Debug, Clone, Serialize, Deserialize, Type, Event)]
pub struct McpApprovalsChanged;

#[tauri::command]
pub async fn get_mcp_status(mcp: State<'_, McpService>) -> Result<McpStatus, CommandError> {
    Ok(mcp.status().await?)
}

/// Saves the settings and starts, stops or moves the server to match them.
#[tauri::command]
pub async fn set_mcp_settings(
    mcp: State<'_, McpService>,
    settings: McpSettings,
) -> Result<McpStatus, CommandError> {
    Ok(mcp.configure(settings).await?)
}

#[tauri::command]
pub async fn get_mcp_token(store: State<'_, Store>) -> Result<String, CommandError> {
    Ok(store.mcp_token().await?)
}

#[tauri::command]
pub async fn new_mcp_token(store: State<'_, Store>) -> Result<String, CommandError> {
    Ok(store.new_mcp_token().await?)
}

#[tauri::command]
pub async fn get_mcp_log(store: State<'_, Store>) -> Result<Vec<McpLogEntry>, CommandError> {
    Ok(store.mcp_log(LOG_ROWS).await?)
}

#[tauri::command]
pub async fn clear_mcp_log(store: State<'_, Store>) -> Result<(), CommandError> {
    Ok(store.clear_mcp_log().await?)
}

#[tauri::command]
pub fn list_mcp_approvals(mcp: State<'_, McpService>) -> Vec<McpApproval> {
    mcp.approvals().pending()
}

#[tauri::command]
pub fn answer_mcp_approval(mcp: State<'_, McpService>, id: u32, approved: bool) {
    mcp.approvals().answer(id, approved);
}
