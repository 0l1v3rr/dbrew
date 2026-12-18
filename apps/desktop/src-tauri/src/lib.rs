use std::sync::Arc;

use dbrew_drivers::Sessions;
use dbrew_mcp::McpService;
use dbrew_store::{Keychain, Store};
use tauri::{AppHandle, Manager};
use tauri_specta::Event;

use crate::commands::mcp::McpApprovalsChanged;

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

/// Tells the UI, and brings the window to the front for a change that starts to wait.
fn approvals_changed(app: &AppHandle, added: bool) {
    let _ = McpApprovalsChanged.emit(app);
    if added && let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = bindings::builder();

    #[cfg(debug_assertions)]
    bindings::export(&builder).expect("failed to export TypeScript bindings");

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(builder.invoke_handler())
        .setup(move |app| {
            builder.mount_events(app)?;
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let store = tauri::async_runtime::block_on(Store::open(
                &data_dir.join("dbrew.sqlite"),
                Arc::new(Keychain::new(&app.config().identifier)),
            ))?;
            let sessions = Sessions::default();
            let (name, port) = mcp_flavor();
            let handle = app.handle().clone();
            let mcp = McpService::new(store.clone(), sessions.clone(), name, port, move |added| {
                approvals_changed(&handle, added);
            });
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
