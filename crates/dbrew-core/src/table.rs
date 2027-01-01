use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::DataKind;

/// A column of a table as the data view needs it. `ident` is the name quoted for the engine,
/// ready to be typed into a filter.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TableColumn {
    pub name: String,
    pub ident: String,
    pub data_type: String,
    pub kind: DataKind,
    pub primary_key: bool,
    pub foreign_key: bool,
    pub nullable: bool,
    pub has_default: bool,
    /// The database always computes the value (a generated column or an identity that is
    /// `GENERATED ALWAYS`), so it cannot be written.
    pub generated: bool,
    /// The values to pick from, as the engine writes them: the labels of an enum, or true and false.
    pub values: Option<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TableSort {
    pub column: String,
    pub descending: bool,
}

/// Which rows of a table to load. `columns` are the columns to read, in order; `None` reads all
/// of them. `filter` is a condition as written after `WHERE`, or empty.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TableQuery {
    pub columns: Option<Vec<String>>,
    pub filter: String,
    pub sort: Vec<TableSort>,
    pub limit: u32,
    pub offset: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum ReadOnlyReason {
    View,
    NoPrimaryKey,
    NoPermission,
}

/// One row: every value as the text the engine shows for it. `key` holds the primary key
/// values, in the order of the key columns, and is empty for a table without one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TableRow {
    pub key: Vec<String>,
    pub values: Vec<Option<String>>,
}

/// `columns` are all columns of the table; the values of a row follow the columns of the query.
#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TablePage {
    pub columns: Vec<TableColumn>,
    pub rows: Vec<TableRow>,
    pub has_more: bool,
    pub estimated_rows: Option<f64>,
    pub read_only: Option<ReadOnlyReason>,
}

/// One change to a table. Values are text, like the ones a page returns; a column that is left
/// out of an insert gets its default.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum RowChange {
    Insert {
        values: BTreeMap<String, Option<String>>,
    },
    Update {
        key: Vec<String>,
        values: BTreeMap<String, Option<String>>,
    },
    Delete {
        key: Vec<String>,
    },
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_a_change_by_its_kind() {
        let change: RowChange = serde_json::from_value(serde_json::json!({
            "kind": "update",
            "key": ["7"],
            "values": { "email": null }
        }))
        .unwrap();

        assert_eq!(
            change,
            RowChange::Update {
                key: vec!["7".to_owned()],
                values: BTreeMap::from([("email".to_owned(), None)]),
            }
        );
    }
}
