use dbrew_core::Theme;
use dbrew_store::Store;
use tauri::State;

use crate::commands::error::CommandError;

#[tauri::command]
pub async fn get_theme(store: State<'_, Store>) -> Result<Theme, CommandError> {
    Ok(store.theme().await?)
}

#[tauri::command]
pub async fn set_theme(store: State<'_, Store>, theme: Theme) -> Result<(), CommandError> {
    Ok(store.set_theme(theme).await?)
}
