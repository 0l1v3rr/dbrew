use specta_typescript::Typescript;
use tauri_specta::{Builder, collect_commands};

use crate::commands;

pub const BINDINGS_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../src/bindings.gen.ts");

pub fn builder() -> Builder<tauri::Wry> {
    Builder::<tauri::Wry>::new().commands(collect_commands![
        commands::engines::list_engines,
        commands::settings::get_theme,
        commands::settings::set_theme,
    ])
}

pub fn export(builder: &Builder<tauri::Wry>) -> Result<(), specta_typescript::Error> {
    builder.export(Typescript::default(), BINDINGS_PATH)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exports_typescript_bindings() {
        export(&builder()).unwrap();
    }
}
