use serde::{Deserialize, Serialize};
use specta::Type;

use crate::QueryColumn;

/// What a key of a key-value database holds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum KeyKind {
    String,
    List,
    Set,
    Hash,
    SortedSet,
    Stream,
    Json,
    /// A type DBrew cannot show the content of.
    Other,
}

/// Which keys to list. `filter` is a part of the name, or a pattern with the wildcards of the
/// engine; empty lists all keys. `cursor` is the one of the page before, `None` for the first page.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct KeyQuery {
    pub filter: String,
    pub kind: Option<KeyKind>,
    pub cursor: Option<String>,
}

/// `name` is the key as text: a byte that is no text is written as `\xff` and a backslash as
/// `\\`, so that it always leads back to the same key.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct KeyEntry {
    pub name: String,
    pub kind: KeyKind,
}

/// The keys come in no order. A page can be short or even empty while there are more: only a
/// missing `cursor` says that it was the last one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct KeyPage {
    pub keys: Vec<KeyEntry>,
    pub cursor: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct KeyValue {
    pub kind: KeyKind,
    /// The type as the engine calls it.
    pub type_name: String,
    /// How long the key has left; none when it does not expire.
    pub ttl_ms: Option<f64>,
    /// The memory it takes; none when the user may not ask.
    pub size_bytes: Option<f64>,
    pub content: KeyContent,
}

#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum KeyContent {
    /// `length` is the whole length in bytes, also when only the start was read.
    Text {
        text: String,
        length: f64,
        truncated: bool,
        /// It is no text, so it shows as `\xff` and cannot be edited.
        binary: bool,
    },
    /// One page of a collection with `total` entries. `cursor` leads to the next page.
    Rows {
        columns: Vec<QueryColumn>,
        rows: Vec<Vec<Option<String>>>,
        total: f64,
        cursor: Option<String>,
    },
    Unsupported,
}

/// A change to one key. Keys are named as in `KeyEntry`, cells are the ones `KeyContent` shows.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum KeyChange {
    /// A new key with its text, or the cells of its first entry.
    Create {
        key: String,
        key_kind: KeyKind,
        values: Vec<String>,
        seconds: Option<u32>,
    },
    /// Another text for a string or a JSON document. `from` is the one the user saw.
    SetText {
        key: String,
        from: String,
        to: String,
    },
    SetEntries {
        key: String,
        changes: Vec<EntryChange>,
    },
    Rename {
        key: String,
        to: String,
    },
    /// The key expires after `seconds`, or never.
    Expire {
        key: String,
        seconds: Option<u32>,
    },
    Delete {
        key: String,
    },
}

/// A change to one entry of a collection. `from` has the cells the user saw.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum EntryChange {
    Insert { values: Vec<String> },
    Update { from: Vec<String>, to: Vec<String> },
    Delete { from: Vec<String> },
}
