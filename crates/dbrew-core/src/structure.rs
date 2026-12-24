use serde::{Deserialize, Serialize};
use specta::Type;

use crate::ColumnKey;

/// Something only one engine knows about a schema or a relation (its owner, its collation),
/// shown as it is.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Property {
    pub label: String,
    pub value: String,
}

impl Property {
    pub fn new(label: &str, value: impl Into<String>) -> Self {
        Self {
            label: label.to_owned(),
            value: value.into(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum RelationKind {
    Table,
    View,
}

/// A table or view as the Structure tab lists it. `id` is the id of its schema node. The sizes
/// are bytes; a size or a row count the engine does not keep is none.
#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct RelationSummary {
    pub id: String,
    pub name: String,
    pub kind: RelationKind,
    /// What makes it special, like the detail of its schema node: "materialized", "partitioned".
    pub detail: Option<String>,
    pub rows: Option<f64>,
    pub data_bytes: Option<f64>,
    pub index_bytes: Option<f64>,
    pub comment: Option<String>,
    pub properties: Vec<Property>,
    /// What the user may do, as far as the engine can tell. The database still has the last
    /// word when the change runs.
    pub can_drop: bool,
    pub can_truncate: bool,
    pub can_drop_columns: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SchemaStructure {
    pub properties: Vec<Property>,
    pub relations: Vec<RelationSummary>,
    /// A drop or truncate can take what depends on the relation with it (`CASCADE`).
    pub cascade: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ColumnStructure {
    pub name: String,
    pub data_type: String,
    pub nullable: bool,
    /// The default as the engine writes it, or the expression of a generated column.
    pub default: Option<String>,
    /// What else the engine says about the column: "auto_increment", "identity always".
    pub extra: Option<String>,
    pub comment: Option<String>,
    pub key: Option<ColumnKey>,
}

/// An index of a table. A part that is an expression is written as the engine shows it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct IndexStructure {
    pub name: String,
    pub columns: Vec<String>,
    pub unique: bool,
    pub primary: bool,
    /// How the index is built ("btree"), when the engine says.
    pub method: Option<String>,
}

/// A foreign key with its rules as SQL writes them ("CASCADE", "NO ACTION"). `references` is the
/// id of the schema node of the other table.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ForeignKeyStructure {
    pub name: Option<String>,
    pub columns: Vec<String>,
    pub references: String,
    pub referenced_columns: Vec<String>,
    pub on_update: String,
    pub on_delete: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TableStructure {
    pub columns: Vec<ColumnStructure>,
    pub indexes: Vec<IndexStructure>,
    pub foreign_keys: Vec<ForeignKeyStructure>,
}

/// A change the Structure tab can make. Relations and tables are the ids of their schema nodes,
/// columns are column names. `cascade` counts only where `SchemaStructure::cascade` is set.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum StructureChange {
    Drop {
        relations: Vec<String>,
        cascade: bool,
    },
    /// Deletes every row of the tables.
    Truncate { tables: Vec<String>, cascade: bool },
    DropColumns {
        table: String,
        columns: Vec<String>,
        cascade: bool,
    },
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_a_change_by_its_kind() {
        let change: StructureChange = serde_json::from_value(serde_json::json!({
            "kind": "dropColumns",
            "table": "public.orders",
            "columns": ["note"],
            "cascade": false
        }))
        .unwrap();

        assert_eq!(
            change,
            StructureChange::DropColumns {
                table: "public.orders".to_owned(),
                columns: vec!["note".to_owned()],
                cascade: false,
            }
        );
    }
}
