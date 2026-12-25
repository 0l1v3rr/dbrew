use std::sync::Arc;

use dbrew_drivers::Sessions;
use dbrew_mcp::{McpEvent, McpService};
use dbrew_store::{Keychain, Store};
use tauri::{AppHandle, Manager};
use tauri_plugin_log::{RotationStrategy, Target, TargetKind};
use tauri_specta::Event;

use crate::commands::diagnostics::LOG_FILE;
use crate::commands::mcp::{McpApprovalsChanged, WorkspaceChanged};

mod bindings;
mod commands;

/// The name and port of the MCP server: a dev build has its own, so it runs next to the
/// installed app (D-040).
const fn mcp_flavor() -> (&'static str, u16) {
    if tauri::is_dev() {
        ("dbrew-dev", 7481)
    } else {
        ("dbrew", 7480)
    }
}

/// Tells the UI, and brings the window to the front when something starts to wait for the user.
fn on_mcp_event(app: &AppHandle, event: McpEvent) {
    match event {
        McpEvent::WorkspaceChanged => {
            let _ = WorkspaceChanged.emit(app);
        }
        McpEvent::WaitingChanged { ask_user } => {
            let _ = McpApprovalsChanged.emit(app);
            if ask_user && let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
    }
}

/// Only warnings and errors, and DBrew's own messages: the log must not hold queries, data or
/// connection details (D-043), which is why sqlx, that logs statements, is off.
fn log_plugin() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_log::Builder::new()
        .targets([
            Target::new(TargetKind::Stdout),
            Target::new(TargetKind::LogDir {
                file_name: Some(LOG_FILE.into()),
            }),
        ])
        .level(log::LevelFilter::Warn)
        .level_for("dbrew_desktop_lib", log::LevelFilter::Info)
        .level_for("sqlx", log::LevelFilter::Off)
        .max_file_size(512 * 1024)
        .rotation_strategy(RotationStrategy::KeepSome(2))
        .build()
}

fn log_panics() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        log::error!("{info}");
        log::logger().flush();
        default_hook(info);
    }));
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    log_panics();

    let builder = bindings::builder();

    #[cfg(debug_assertions)]
    bindings::export(&builder).expect("failed to export TypeScript bindings");

    tauri::Builder::default()
        .plugin(log_plugin())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app)?;
            log::info!(
                "DBrew {} started on {} {}",
                app.package_info().version,
                std::env::consts::OS,
                std::env::consts::ARCH
            );
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let store = tauri::async_runtime::block_on(Store::open(
                &data_dir.join("dbrew.sqlite"),
                Arc::new(Keychain::new(&app.config().identifier)),
            ))?;
            let sessions = Sessions::default();
            let (name, port) = mcp_flavor();
            let handle = app.handle().clone();
            let mcp = McpService::new(
                store.clone(),
                sessions.clone(),
                name,
                port,
                data_dir.join("diagrams"),
                move |event| on_mcp_event(&handle, event),
            );
            // A server that cannot start (a taken port) does not stop the app: its status says why.
            tauri::async_runtime::block_on(mcp.apply())?;
            app.manage(store);
            app.manage(sessions);
            app.manage(mcp);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
