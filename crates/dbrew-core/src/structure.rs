use serde::{Deserialize, Serialize};
use specta::Type;

use crate::{AccessChange, ColumnKey};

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
    /// Change the table itself: its name, columns, indexes and keys.
    pub can_alter: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SchemaStructure {
    pub properties: Vec<Property>,
    pub relations: Vec<RelationSummary>,
    /// The user may create tables here, as far as the engine can tell.
    pub can_create: bool,
    pub support: StructureSupport,
}

/// What the engine can do to a structure, so the UI offers only that without knowing the engine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct StructureSupport {
    /// A drop or truncate can take what depends on the relation with it (`CASCADE`).
    pub cascade: bool,
    /// A truncate can start the numbering of the rows again (`RESTART IDENTITY`).
    pub restart_identity: bool,
    /// Tables and columns have comments.
    pub comments: bool,
    /// A column can say that the database numbers its rows.
    pub auto_increment: bool,
    /// An existing table takes any change. Without it a column can only be added, renamed and
    /// dropped, and the keys and checks are set when the table is created.
    pub alter: bool,
    /// Common column types, to suggest; the first one suits a numbered key.
    pub types: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ColumnStructure {
    pub name: String,
    pub data_type: String,
    pub nullable: bool,
    /// The default as SQL, or the expression of a generated column.
    pub default: Option<String>,
    /// What else the engine says about the column: "auto_increment", "identity always".
    pub extra: Option<String>,
    pub comment: Option<String>,
    pub key: Option<ColumnKey>,
    /// The database computes the value from an expression.
    pub generated: bool,
    /// The values the column can take, when its type lists them (an enum or a set).
    pub values: Option<Vec<String>>,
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
    /// Not an index the engine made on its own for a constraint it cannot drop.
    pub can_drop: bool,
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
    pub checks: Vec<CheckStructure>,
}

/// A condition every row must meet, as the engine writes it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CheckStructure {
    pub name: Option<String>,
    pub condition: String,
    /// It can go on its own: not one that belongs to a column or to a parent table.
    pub can_drop: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum RoutineKind {
    Function,
    Procedure,
}

/// A function or procedure of a schema. `id` is the id of its schema node.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Routine {
    pub id: String,
    pub name: String,
    pub kind: RoutineKind,
    /// As SQL writes them, without the parentheses.
    pub arguments: String,
    pub returns: Option<String>,
    pub language: String,
    pub comment: Option<String>,
    pub properties: Vec<Property>,
    /// The statement that creates it; none when the user may not read it.
    pub source: Option<String>,
}

/// The function a trigger runs, for an engine where that is a function of its own.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct TriggerFunction {
    /// The id of its schema node.
    pub id: String,
    pub name: String,
    pub source: String,
}

/// A trigger of a table or view. `table` is the id of the schema node of that relation; the
/// words are SQL's own: "BEFORE", "INSERT".
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Trigger {
    /// Unique within the schema.
    pub id: String,
    pub name: String,
    pub table: String,
    pub table_name: String,
    pub timing: String,
    pub events: Vec<String>,
    pub enabled: bool,
    /// The statement that creates it.
    pub source: String,
    pub function: Option<TriggerFunction>,
}

/// A column by the id of the schema node of its table.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ColumnUse {
    pub table: String,
    pub table_name: String,
    pub column: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct EnumType {
    pub name: String,
    pub comment: Option<String>,
    /// In the order the database sorts them.
    pub values: Vec<String>,
    pub used_by: Vec<ColumnUse>,
}

/// What a schema holds besides its relations. A list the engine has nothing like is none.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct SchemaObjects {
    pub routines: Option<Vec<Routine>>,
    pub triggers: Vec<Trigger>,
    pub enums: Option<Vec<EnumType>>,
}

/// A column as the user fills it in. `data_type` and `default` are SQL, written as they are.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ColumnInput {
    pub name: String,
    pub data_type: String,
    pub nullable: bool,
    pub default: Option<String>,
    /// The database numbers the rows. Counts only for a new column.
    pub auto_increment: bool,
    pub comment: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum IndexKind {
    Index,
    Unique,
    /// The primary key, which has no name of its own.
    Primary,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct IndexInput {
    pub name: String,
    pub kind: IndexKind,
    pub columns: Vec<String>,
}

/// What happens to the rows that point to a row that changes or goes.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum ReferentialAction {
    NoAction,
    Restrict,
    Cascade,
    SetNull,
    SetDefault,
}

impl ReferentialAction {
    pub const fn as_sql(self) -> &'static str {
        match self {
            Self::NoAction => "NO ACTION",
            Self::Restrict => "RESTRICT",
            Self::Cascade => "CASCADE",
            Self::SetNull => "SET NULL",
            Self::SetDefault => "SET DEFAULT",
        }
    }
}

/// `references` is the id of the schema node of the other table. Without a name the database
/// picks one.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ForeignKeyInput {
    pub name: Option<String>,
    pub columns: Vec<String>,
    pub references: String,
    pub referenced_columns: Vec<String>,
    pub on_update: ReferentialAction,
    pub on_delete: ReferentialAction,
}

/// What a new database can be created with.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseOptions {
    pub encodings: Vec<DatabaseEncoding>,
    /// What the server uses when nothing is picked.
    pub default_encoding: String,
    pub default_collation: String,
    /// The connection shows every database of its server, so a new one needs no connection of its
    /// own.
    pub shows_every_database: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
pub struct DatabaseEncoding {
    pub name: String,
    /// The collations that work with the encoding.
    pub collations: Vec<String>,
}

/// A change to the structure of a database or to its users, or a new database. Schemas, relations
/// and tables are the ids of their schema nodes, columns are column names. What an engine cannot do
/// (`StructureSupport`) is refused, or left out where it only adds to a change (`cascade`,
/// `restart_identity`).
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum StructureChange {
    /// Creates a database on the server of the connection. The server picks what is left out.
    CreateDatabase {
        name: String,
        encoding: Option<String>,
        collation: Option<String>,
    },
    CreateTable {
        schema: String,
        name: String,
        comment: Option<String>,
        columns: Vec<ColumnInput>,
        primary_key: Vec<String>,
    },
    /// Renames the table, sets its comment, or both.
    EditTable {
        table: String,
        name: String,
        comment: Option<String>,
    },
    Drop {
        relations: Vec<String>,
        cascade: bool,
    },
    /// Deletes every row of the tables.
    Truncate {
        tables: Vec<String>,
        cascade: bool,
        restart_identity: bool,
    },
    AddColumn {
        table: String,
        column: ColumnInput,
    },
    /// Changes `column` into `to`: only what differs from the column as it is.
    EditColumn {
        table: String,
        column: String,
        to: ColumnInput,
    },
    DropColumns {
        table: String,
        columns: Vec<String>,
        cascade: bool,
    },
    AddIndex {
        table: String,
        index: IndexInput,
    },
    DropIndex {
        table: String,
        index: String,
        cascade: bool,
    },
    AddForeignKey {
        table: String,
        key: ForeignKeyInput,
    },
    DropForeignKey {
        table: String,
        name: String,
    },
    /// `condition` is SQL, written as it is. Without a name the database picks one.
    AddCheck {
        table: String,
        name: Option<String>,
        condition: String,
    },
    DropCheck {
        table: String,
        name: String,
    },
    /// Changes the users or their permissions.
    Access {
        change: AccessChange,
    },
}

impl StructureChange {
    /// The same change with every password masked, to write the SQL the user reads.
    pub fn masked(&self) -> Self {
        match self {
            Self::Access { change } => Self::Access {
                change: change.masked(),
            },
            other => other.clone(),
        }
    }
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
