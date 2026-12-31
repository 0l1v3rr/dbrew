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
    /// The keys of a key-value database.
    Keys,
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
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ForeignKey {
    pub table: String,
    pub columns: Vec<String>,
    pub references: String,
    pub referenced_columns: Vec<String>,
    /// At most one row of `table` points to a referenced row: a primary key or a unique index
    /// covers the columns.
    pub unique: bool,
    /// A row may point to nothing: one of the columns takes NULL.
    pub nullable: bool,
}

/// What a diagram shows about a table besides its columns and keys. `table` is the id of its
/// schema node; the columns are in the table's order.
#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TableDetails {
    pub table: String,
    /// The row count from the database's statistics; none when it has not counted yet.
    pub rows: Option<f64>,
    pub columns: Vec<ColumnDetails>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ColumnDetails {
    pub name: String,
    pub nullable: bool,
    /// A unique index on this column alone, the primary key included.
    pub unique: bool,
    /// An index starts with this column, so finding rows by it is fast.
    pub indexed: bool,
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

    #[test]
    fn serializes_a_foreign_key_with_what_its_relation_type_needs() {
        let key = ForeignKey {
            table: "public.orders".to_owned(),
            columns: vec!["customer_id".to_owned()],
            references: "public.customers".to_owned(),
            referenced_columns: vec!["id".to_owned()],
            unique: false,
            nullable: true,
        };

        let json = serde_json::to_value(&key).unwrap();

        assert_eq!(
            json,
            serde_json::json!({
                "table": "public.orders",
                "columns": ["customer_id"],
                "references": "public.customers",
                "referencedColumns": ["id"],
                "unique": false,
                "nullable": true
            })
        );
    }
}
