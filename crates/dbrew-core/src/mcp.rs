use std::str::FromStr;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::connection::ConnectionInput;
use crate::schema::{ForeignKey, SchemaNode, TableDetails};

/// What an AI client may do on a connection through the MCP server (D-041). Each level includes
/// the ones before it.
#[derive(
    Debug, Clone, Copy, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize, Type,
)]
#[serde(rename_all = "lowercase")]
pub enum AiAccess {
    None,
    Schema,
    #[default]
    Read,
    Write,
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
#[error("unknown AI access {0:?}")]
pub struct UnknownAiAccess(pub String);

impl AiAccess {
    pub const ALL: [AiAccess; 4] = [
        AiAccess::None,
        AiAccess::Schema,
        AiAccess::Read,
        AiAccess::Write,
    ];

    pub const fn as_str(self) -> &'static str {
        match self {
            AiAccess::None => "none",
            AiAccess::Schema => "schema",
            AiAccess::Read => "read",
            AiAccess::Write => "write",
        }
    }
}

impl FromStr for AiAccess {
    type Err = UnknownAiAccess;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        AiAccess::ALL
            .into_iter()
            .find(|access| access.as_str() == value)
            .ok_or_else(|| UnknownAiAccess(value.to_owned()))
    }
}

/// The saved MCP server settings. `port` is `None` until the user picks one: the app then uses
/// its default.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase", default)]
pub struct McpSettings {
    pub enabled: bool,
    pub port: Option<u16>,
}

impl Default for McpSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            port: None,
        }
    }
}

/// The MCP server as the settings page shows it. `port` is the one it listens on, or would.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct McpStatus {
    /// The name to add the server under in an AI client: a dev build has its own.
    pub name: String,
    pub enabled: bool,
    pub port: u16,
    pub running: bool,
    /// Why the server is not running although it is enabled.
    pub error: Option<String>,
}

/// A change on a production connection that waits for the user's yes or no.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct McpApproval {
    pub id: u32,
    pub connection_id: String,
    pub connection: String,
    pub client: Option<String>,
    pub sql: String,
}

/// A connection an AI client filled in: the app shows it in the form, and the user saves it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct McpConnectionDraft {
    pub id: u32,
    pub client: Option<String>,
    /// The saved connection this changes, or `None` for a new one.
    pub connection_id: Option<String>,
    pub connection: ConnectionInput,
    /// What differs from the saved connection. Empty for a new one.
    pub changes: Vec<McpFieldChange>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct McpFieldChange {
    pub label: String,
    pub before: Option<String>,
    pub after: Option<String>,
}

/// A diagram an AI client asked for. The UI draws it, with the code of the diagram tab.
#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct McpDiagram {
    pub id: u32,
    pub connection_id: String,
    /// The schema tree with the tables to draw.
    pub schema: Vec<SchemaNode>,
    pub keys: Vec<ForeignKey>,
    pub details: Vec<TableDetails>,
    /// Every table of the database: the layout of the user's own diagram then applies.
    pub all_tables: bool,
    /// `None` leaves it to the user's own diagram.
    pub keys_only: Option<bool>,
}

/// A drawn diagram: PNG images as base64.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
pub struct McpDrawing {
    pub image: String,
    /// Small enough for an AI client.
    pub preview: String,
    /// The text in the preview is large enough to read.
    pub readable: bool,
    pub tables: u32,
}

/// One tool call of an AI client, as the activity log keeps it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct McpCall {
    pub client: Option<String>,
    pub connection: Option<String>,
    pub tool: &'static str,
    pub statement: Option<String>,
    pub ok: bool,
    pub outcome: String,
    pub duration_ms: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct McpLogEntry {
    pub id: u32,
    /// UTC, ISO 8601.
    pub at: String,
    pub client: Option<String>,
    pub connection: Option<String>,
    pub tool: String,
    pub statement: Option<String>,
    pub ok: bool,
    pub outcome: String,
    pub duration_ms: u32,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_access_level_includes_the_ones_before_it() {
        assert!(AiAccess::ALL.is_sorted());
    }

    #[test]
    fn reads_an_access_level_from_its_name() {
        for access in AiAccess::ALL {
            assert_eq!(access.as_str().parse(), Ok(access));
        }
    }

    #[test]
    fn settings_saved_before_a_field_existed_get_its_default() {
        let settings: McpSettings = serde_json::from_str(r#"{"enabled":false}"#).unwrap();

        assert_eq!(
            settings,
            McpSettings {
                enabled: false,
                port: None
            }
        );
    }
}
