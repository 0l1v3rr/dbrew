use dbrew_store::Store;
use tauri::Manager;

mod bindings;
mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = bindings::builder();

    #[cfg(debug_assertions)]
    bindings::export(&builder).expect("failed to export TypeScript bindings");

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let store =
                tauri::async_runtime::block_on(Store::open(&data_dir.join("dbrew.sqlite")))?;
            app.manage(store);
            Ok(())
        })
        .invoke_handler(builder.invoke_handler())
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
