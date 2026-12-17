use dbrew_core::{Project, fetch_favicon};
use dbrew_store::Store;
use tauri::State;

use crate::commands::error::CommandError;

#[tauri::command]
pub async fn list_projects(store: State<'_, Store>) -> Result<Vec<Project>, CommandError> {
    Ok(store.list_projects().await?)
}

#[tauri::command]
pub async fn create_project(
    store: State<'_, Store>,
    name: String,
) -> Result<Project, CommandError> {
    Ok(store.create_project(&name).await?)
}

#[tauri::command]
pub async fn update_project(store: State<'_, Store>, project: Project) -> Result<(), CommandError> {
    Ok(store.update_project(&project).await?)
}

#[tauri::command]
pub async fn reorder_projects(
    store: State<'_, Store>,
    ids: Vec<String>,
) -> Result<(), CommandError> {
    Ok(store.reorder_projects(&ids).await?)
}

#[tauri::command]
pub async fn delete_project(
    store: State<'_, Store>,
    id: String,
    with_connections: bool,
) -> Result<(), CommandError> {
    Ok(store.delete_project(&id, with_connections).await?)
}

#[tauri::command]
pub async fn fetch_project_icon(url: String) -> Result<String, CommandError> {
    Ok(fetch_favicon(&url).await?)
}
