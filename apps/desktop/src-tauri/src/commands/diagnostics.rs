use serde::Serialize;
use specta::Type;
use tauri::{AppHandle, Manager};

use crate::commands::error::CommandError;

pub const LOG_FILE: &str = "dbrew";
const LOG_LINES: usize = 200;

/// What a bug report needs: the version, the system and the end of the log file.
#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Diagnostics {
    version: String,
    os: String,
    arch: String,
    log: String,
}

#[tauri::command]
pub fn get_diagnostics(app: AppHandle) -> Result<Diagnostics, CommandError> {
    let path = app.path().app_log_dir()?.join(format!("{LOG_FILE}.log"));
    let log = std::fs::read_to_string(path).unwrap_or_default();
    let lines: Vec<&str> = log.lines().collect();
    Ok(Diagnostics {
        version: app.package_info().version.to_string(),
        os: std::env::consts::OS.to_owned(),
        arch: std::env::consts::ARCH.to_owned(),
        log: lines[lines.len().saturating_sub(LOG_LINES)..].join("\n"),
    })
}
