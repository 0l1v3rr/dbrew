use crate::commands::error::CommandError;

/// Writes a file the UI made (an exported image) to the path the user picked in the save dialog.
#[tauri::command]
pub async fn save_file(path: String, contents: Vec<u8>) -> Result<(), CommandError> {
    tauri::async_runtime::spawn_blocking(move || std::fs::write(path, contents)).await??;
    Ok(())
}
