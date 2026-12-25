use dbrew_core::{
    McpApproval, McpConnectionDraft, McpDiagram, McpDrawing, McpLogEntry, McpSettings, McpStatus,
};
use dbrew_mcp::McpService;
use dbrew_store::Store;
use serde::{Deserialize, Serialize};
use specta::Type;
use tauri::State;
use tauri_specta::Event;

use crate::commands::error::CommandError;

const LOG_ROWS: u32 = 200;

/// What waits for the UI (changes to approve, connections to save, diagrams to draw) is no longer
/// what it knows: it asks for the lists.
#[derive(Debug, Clone, Serialize, Deserialize, Type, Event)]
pub struct McpApprovalsChanged;

/// An AI client changed a project or added a connection: the UI loads them again.
#[derive(Debug, Clone, Serialize, Deserialize, Type, Event)]
pub struct WorkspaceChanged;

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

#[tauri::command]
pub fn list_mcp_connection_drafts(mcp: State<'_, McpService>) -> Vec<McpConnectionDraft> {
    mcp.approvals().drafts()
}

/// `saved` is the id of the connection the user saved, or `None` when they closed the form.
#[tauri::command]
pub fn answer_mcp_connection_draft(mcp: State<'_, McpService>, id: u32, saved: Option<String>) {
    mcp.approvals().answer_draft(id, saved);
}

#[tauri::command]
pub fn list_mcp_diagrams(mcp: State<'_, McpService>) -> Vec<McpDiagram> {
    mcp.approvals().diagrams()
}

/// `drawing` is `None` when the diagram could not be drawn.
#[tauri::command]
pub fn answer_mcp_diagram(mcp: State<'_, McpService>, id: u32, drawing: Option<McpDrawing>) {
    mcp.approvals().answer_diagram(id, drawing);
}
