use dbrew_core::{Engine, EngineInfo};
use specta_typescript::Typescript;
use tauri_specta::{Builder, collect_commands, collect_events};

use crate::commands;

pub const BINDINGS_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../src/bindings.gen.ts");
pub const ENGINES_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../src/engines.gen.ts");

pub fn builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new()
        .typ::<EngineInfo>()
        .commands(collect_commands![
            commands::projects::list_projects,
            commands::projects::create_project,
            commands::projects::update_project,
            commands::projects::reorder_projects,
            commands::projects::delete_project,
            commands::projects::fetch_project_icon,
            commands::connections::list_connections,
            commands::connections::create_connection,
            commands::connections::update_connection,
            commands::connections::delete_connection,
            commands::connections::arrange_connections,
            commands::connections::set_connection_ai_access,
            commands::sessions::test_connection,
            commands::sessions::open_connection,
            commands::sessions::close_connection,
            commands::sessions::load_schema,
            commands::sessions::load_foreign_keys,
            commands::sessions::load_table_details,
            commands::sessions::load_schema_structure,
            commands::sessions::load_schema_objects,
            commands::sessions::load_table_structure,
            commands::sessions::load_database_options,
            commands::sessions::add_database_connection,
            commands::sessions::structure_change_sql,
            commands::sessions::load_users,
            commands::sessions::load_table_access,
            commands::sessions::load_user_access,
            commands::sessions::run_password_change,
            commands::sessions::load_table,
            commands::sessions::load_keys,
            commands::sessions::load_key,
            commands::sessions::key_change_commands,
            commands::sessions::change_key,
            commands::sessions::count_rows,
            commands::sessions::table_changes_sql,
            commands::sessions::save_table,
            commands::sessions::unfiltered_writes,
            commands::sessions::run_query,
            commands::sessions::stop_query,
            commands::sessions::connections_to_reconnect,
            commands::settings::get_theme,
            commands::settings::set_theme,
            commands::settings::get_reconnect,
            commands::settings::set_reconnect,
            commands::settings::get_preferences,
            commands::settings::set_preferences,
            commands::settings::tabs_to_restore,
            commands::settings::set_tabs,
            commands::mcp::get_mcp_status,
            commands::mcp::set_mcp_settings,
            commands::mcp::get_mcp_token,
            commands::mcp::new_mcp_token,
            commands::mcp::get_mcp_log,
            commands::mcp::clear_mcp_log,
            commands::mcp::list_mcp_approvals,
            commands::mcp::answer_mcp_approval,
            commands::mcp::list_mcp_connection_drafts,
            commands::mcp::answer_mcp_connection_draft,
            commands::mcp::list_mcp_diagrams,
            commands::mcp::answer_mcp_diagram,
            commands::diagnostics::get_diagnostics,
            commands::files::save_file,
        ])
        .events(collect_events![
            commands::mcp::McpApprovalsChanged,
            commands::mcp::WorkspaceChanged,
        ])
}

pub fn export(builder: &Builder<tauri::Wry>) -> Result<(), Box<dyn std::error::Error>> {
    builder.export(Typescript::default(), BINDINGS_PATH)?;
    std::fs::write(ENGINES_PATH, engines_module()?)?;
    Ok(())
}

// The specs are static, so the UI gets them as a typed constant instead of through IPC. That also
// gives the browser build, the gallery and the tests the real specs.
fn engines_module() -> Result<String, serde_json::Error> {
    let engines: Vec<EngineInfo> = Engine::ALL.into_iter().map(Engine::info).collect();
    Ok(format!(
        "// Generated from `Engine::ALL` in dbrew-core by src-tauri/src/bindings.rs. Do not edit.\n\
         import type {{ EngineInfo }} from \"@/bindings.gen.ts\";\n\n\
         export const engines: EngineInfo[] = {};\n",
        serde_json::to_string_pretty(&engines)?
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exports_typescript_bindings() {
        export(&builder()).unwrap();
    }

    #[test]
    fn exports_every_engine_once() {
        let module = engines_module().unwrap();

        for engine in Engine::ALL {
            let id = format!("\"id\": \"{}\"", engine.as_str());
            assert_eq!(module.matches(&id).count(), 1, "{id}");
        }
    }
}
