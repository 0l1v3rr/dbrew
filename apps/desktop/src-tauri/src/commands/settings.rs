use dbrew_core::{Preferences, SavedTabs, Theme};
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

#[tauri::command]
pub async fn get_reconnect(store: State<'_, Store>) -> Result<bool, CommandError> {
    Ok(store.reconnect().await?)
}

#[tauri::command]
pub async fn set_reconnect(store: State<'_, Store>, reconnect: bool) -> Result<(), CommandError> {
    Ok(store.set_reconnect(reconnect).await?)
}

#[tauri::command]
pub async fn get_preferences(store: State<'_, Store>) -> Result<Preferences, CommandError> {
    Ok(store.preferences().await?)
}

#[tauri::command]
pub async fn set_preferences(
    store: State<'_, Store>,
    preferences: Preferences,
) -> Result<(), CommandError> {
    Ok(store.set_preferences(preferences).await?)
}

#[tauri::command]
pub async fn tabs_to_restore(store: State<'_, Store>) -> Result<SavedTabs, CommandError> {
    Ok(store.tabs_to_restore().await?)
}

#[tauri::command]
pub async fn set_tabs(store: State<'_, Store>, tabs: SavedTabs) -> Result<(), CommandError> {
    Ok(store.set_tabs(&tabs).await?)
}
