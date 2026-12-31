use std::collections::BTreeMap;
use std::str::FromStr;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::KeyKind;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    Light,
    #[default]
    Dark,
    System,
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
#[error("unknown theme {0:?}")]
pub struct UnknownTheme(pub String);

impl Theme {
    pub const ALL: [Theme; 3] = [Theme::Light, Theme::Dark, Theme::System];

    pub const fn as_str(self) -> &'static str {
        match self {
            Theme::Light => "light",
            Theme::Dark => "dark",
            Theme::System => "system",
        }
    }
}

impl FromStr for Theme {
    type Err = UnknownTheme;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        Theme::ALL
            .into_iter()
            .find(|theme| theme.as_str() == value)
            .ok_or_else(|| UnknownTheme(value.to_owned()))
    }
}

/// The settings that are plain values. A field that is missing in the stored JSON gets its
/// default, so new fields can be added freely.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase", default)]
pub struct Preferences {
    pub restore_tabs: bool,
    pub row_limit: u32,
    pub font_size: u8,
    pub line_numbers: bool,
    pub check_for_updates: bool,
}

impl Preferences {
    pub const MAX_ROW_LIMIT: u32 = 10_000;
    pub const FONT_SIZES: std::ops::RangeInclusive<u8> = 9..=16;

    /// The same preferences with every value inside its allowed range.
    #[must_use]
    pub fn clamped(self) -> Self {
        Self {
            restore_tabs: self.restore_tabs,
            row_limit: self.row_limit.clamp(1, Self::MAX_ROW_LIMIT),
            font_size: self
                .font_size
                .clamp(*Self::FONT_SIZES.start(), *Self::FONT_SIZES.end()),
            line_numbers: self.line_numbers,
            check_for_updates: self.check_for_updates,
        }
    }
}

impl Default for Preferences {
    fn default() -> Self {
        Self {
            restore_tabs: true,
            row_limit: 500,
            font_size: 13,
            line_numbers: true,
            check_for_updates: true,
        }
    }
}

/// Where the user dragged a table of a diagram to.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct DiagramPoint {
    pub x: i32,
    pub y: i32,
}

/// What a structure tab lists of its schema.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum SchemaSection {
    #[default]
    Relations,
    Functions,
    Triggers,
    Types,
}

/// A tab of the main panel, kept so the next start can open it again: a table, a query with
/// its text, a diagram with what the user arranged in it, the structure of a schema, or the users of
/// a server.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum SavedTab {
    Table {
        id: String,
        title: String,
        connection_id: String,
        node_id: String,
    },
    Query {
        id: String,
        title: String,
        connection_id: String,
        /// The table or view the tab was opened on, which its sample statements are for.
        node_id: Option<String>,
        sql: String,
    },
    Diagram {
        id: String,
        title: String,
        connection_id: String,
        /// The ids of the schema nodes of the tables the user hid.
        hidden_tables: Vec<String>,
        keys_only: bool,
        /// By the id of the table's schema node. The other tables are laid out automatically.
        positions: BTreeMap<String, DiagramPoint>,
    },
    Structure {
        id: String,
        title: String,
        connection_id: String,
        /// The id of the node of the schema it shows; none shows the first one.
        schema_id: Option<String>,
        /// The id of the node of the table it is opened on; none shows the schema.
        table_id: Option<String>,
        #[serde(default)]
        section: SchemaSection,
        /// The function or trigger that is open in its section.
        #[serde(default)]
        item_id: Option<String>,
    },
    Users {
        id: String,
        title: String,
        connection_id: String,
        /// The id of the user it is opened on; none shows the list.
        user_id: Option<String>,
    },
    Keys {
        id: String,
        title: String,
        connection_id: String,
        /// What the user typed to find keys.
        filter: String,
        key_kind: Option<KeyKind>,
        /// The name of the key that is open.
        key: Option<String>,
    },
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SavedTabs {
    pub tabs: Vec<SavedTab>,
    pub active_id: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fills_in_preferences_that_were_not_stored() {
        let preferences: Preferences = serde_json::from_str(r#"{"rowLimit":1000}"#).unwrap();

        assert_eq!(
            preferences,
            Preferences {
                row_limit: 1000,
                ..Preferences::default()
            }
        );
    }

    #[test]
    fn reads_a_diagram_tab_with_its_layout() {
        let tab: SavedTab = serde_json::from_str(
            r#"{"kind":"diagram","id":"c1:diagram","title":"shop Diagram","connectionId":"c1",
                "hiddenTables":["public.audit_log"],"keysOnly":true,
                "positions":{"public.orders":{"x":40,"y":-12}}}"#,
        )
        .unwrap();

        assert_eq!(
            tab,
            SavedTab::Diagram {
                id: "c1:diagram".to_owned(),
                title: "shop Diagram".to_owned(),
                connection_id: "c1".to_owned(),
                hidden_tables: vec!["public.audit_log".to_owned()],
                keys_only: true,
                positions: BTreeMap::from([(
                    "public.orders".to_owned(),
                    DiagramPoint { x: 40, y: -12 }
                )]),
            }
        );
    }

    #[test]
    fn reads_a_structure_tab_with_where_it_is() {
        let tab: SavedTab = serde_json::from_str(
            r#"{"kind":"structure","id":"c1:structure","title":"shop Structure",
                "connectionId":"c1","schemaId":"public","tableId":null}"#,
        )
        .unwrap();

        assert_eq!(
            tab,
            SavedTab::Structure {
                id: "c1:structure".to_owned(),
                title: "shop Structure".to_owned(),
                connection_id: "c1".to_owned(),
                schema_id: Some("public".to_owned()),
                table_id: None,
                section: SchemaSection::Relations,
                item_id: None,
            }
        );
    }

    #[test]
    fn reads_a_keys_tab_with_its_filter() {
        let tab: SavedTab = serde_json::from_str(
            r#"{"kind":"keys","id":"c1:keys","title":"Cache Keys","connectionId":"c1",
                "filter":"cart","keyKind":"sortedSet","key":"shop:cart:1"}"#,
        )
        .unwrap();

        assert_eq!(
            tab,
            SavedTab::Keys {
                id: "c1:keys".to_owned(),
                title: "Cache Keys".to_owned(),
                connection_id: "c1".to_owned(),
                filter: "cart".to_owned(),
                key_kind: Some(KeyKind::SortedSet),
                key: Some("shop:cart:1".to_owned()),
            }
        );
    }

    #[test]
    fn clamps_preferences_to_their_ranges() {
        let preferences = Preferences {
            restore_tabs: false,
            row_limit: 0,
            font_size: 99,
            line_numbers: false,
            check_for_updates: false,
        };

        assert_eq!(
            preferences.clamped(),
            Preferences {
                restore_tabs: false,
                row_limit: 1,
                font_size: 16,
                line_numbers: false,
                check_for_updates: false,
            }
        );
    }

    #[test]
    fn round_trips_every_theme_through_its_name() {
        for theme in Theme::ALL {
            assert_eq!(theme.as_str().parse(), Ok(theme));
        }
    }

    #[test]
    fn rejects_an_unknown_name() {
        assert_eq!(
            "sepia".parse::<Theme>(),
            Err(UnknownTheme("sepia".to_owned()))
        );
    }

    #[test]
    fn serializes_every_theme_as_its_name() {
        for theme in Theme::ALL {
            let json = serde_json::to_string(&theme).unwrap();
            assert_eq!(json, format!("\"{}\"", theme.as_str()));
        }
    }
}
