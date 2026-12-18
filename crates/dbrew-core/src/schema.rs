use serde::Serialize;
use specta::Type;

/// One node of a connection's schema tree, as every driver reports it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SchemaNode {
    /// Unique within the connection and stable across refreshes.
    pub id: String,
    pub label: String,
    pub kind: SchemaNodeKind,
    pub detail: Option<String>,
    pub children: Vec<SchemaNode>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum SchemaNodeKind {
    Schema,
    Folder,
    Table,
    View,
    Function,
    Column {
        data: DataKind,
        key: Option<ColumnKey>,
    },
}

/// The family a column type belongs to, so the UI can show it without knowing the engine's types.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum DataKind {
    Number,
    Text,
    Date,
    Bool,
    Json,
    Other,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum ColumnKey {
    Primary,
    Foreign,
}

/// A foreign key of a table. `table` and `references` are the ids of their schema nodes, the
/// columns are column names, in the order of the key.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ForeignKey {
    pub table: String,
    pub columns: Vec<String>,
    pub references: String,
    pub referenced_columns: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_a_column_with_its_data_kind_and_key() {
        let node = SchemaNode {
            id: "public.orders.id".to_owned(),
            label: "id".to_owned(),
            kind: SchemaNodeKind::Column {
                data: DataKind::Number,
                key: Some(ColumnKey::Primary),
            },
            detail: Some("bigint".to_owned()),
            children: Vec::new(),
        };

        let json = serde_json::to_value(&node).unwrap();

        assert_eq!(
            json,
            serde_json::json!({
                "id": "public.orders.id",
                "label": "id",
                "kind": { "type": "column", "data": "number", "key": "primary" },
                "detail": "bigint",
                "children": []
            })
        );
    }
}
