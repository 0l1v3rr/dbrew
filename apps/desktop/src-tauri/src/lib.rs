use std::sync::Arc;

use dbrew_drivers::Sessions;
use dbrew_store::{Keychain, Store};
use tauri::Manager;

mod bindings;
mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = bindings::builder();

    #[cfg(debug_assertions)]
    bindings::export(&builder).expect("failed to export TypeScript bindings");

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let store = tauri::async_runtime::block_on(Store::open(
                &data_dir.join("dbrew.sqlite"),
                Arc::new(Keychain::new(&app.config().identifier)),
            ))?;
            app.manage(store);
            app.manage(Sessions::default());
            Ok(())
        })
        .invoke_handler(builder.invoke_handler())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
