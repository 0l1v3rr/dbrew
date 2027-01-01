use std::path::Path;

use async_trait::async_trait;
use dbrew_core::{
    AccessChange, CheckStructure, ColumnInput, ColumnKey, ColumnStructure, Property, RelationKind,
    RelationSummary, SchemaStructure, TableStructure,
};
use sqlx::SqlitePool;

use super::{DIALECT, SCHEMA, Sqlite, quote, table_id, table_name};
use crate::DriverError;
use crate::sql::access::NO_USERS;
use crate::sql::checks;
use crate::sql::structure::{self, Comments, Ddl, IndexColumn, KeyColumn, Structures, Target};

// SQLite has no TRUNCATE: a DELETE without a condition is its way to empty a table.
pub(super) const DDL: Ddl = Ddl {
    dialect: &DIALECT,
    quote: '"',
    truncate: "DELETE FROM",
    drops_several: false,
    truncates_several: false,
    alters_several: false,
    cascade: false,
    restart_identity: false,
    comments: Comments::Never,
    // An INTEGER primary key is numbered without a word.
    auto_increment: None,
    writes_null: false,
    renames_with_schema: false,
    backslashes: false,
    drop_foreign_key: None,
    types: &["INTEGER", "TEXT", "REAL", "NUMERIC", "BLOB"],
};

const RELATIONS: &str = concat!(
    "SELECT t.name AS name, t.type AS kind, t.wr AS without_rowid, t.strict AS strict \
     FROM pragma_table_list t WHERE ",
    user_relations!(),
    " ORDER BY t.name"
);

const TARGET: &str = concat!(
    "SELECT t.type AS kind FROM pragma_table_list t WHERE t.name = ? AND ",
    user_relations!()
);

// The hidden columns of a virtual table are left out; generated columns are hidden too, but not
// left out.
const COLUMNS: &str = concat!(
    "SELECT c.name AS name, c.type AS data_type, ",
    nullable!(),
    " AS nullable, c.dflt_value AS default_value, c.hidden AS hidden, c.pk > 0 AS primary_key, \
     EXISTS (SELECT 1 FROM pragma_foreign_key_list(t.name, t.schema) f \
             WHERE f.\"from\" = c.name) AS foreign_key \
     FROM pragma_table_list t JOIN pragma_table_xinfo(t.name, t.schema) c \
     WHERE t.name = ? AND c.hidden <> 1 AND ",
    user_relations!(),
    " ORDER BY c.cid"
);

// A part of an index on an expression has no column name.
const INDEXES: &str = concat!(
    "SELECT i.name AS name, i.\"unique\" AS is_unique, i.origin = 'pk' AS is_primary, \
            i.origin = 'c' AS created, \
            ii.name AS column_name \
     FROM pragma_table_list t \
     JOIN pragma_index_list(t.name, t.schema) i \
     JOIN pragma_index_info(i.name, t.schema) ii \
     WHERE t.name = ? AND ",
    user_relations!(),
    " ORDER BY i.origin <> 'pk', i.name, ii.seqno"
);

// A key without referenced columns points to the primary key of the other table.
const FOREIGN_KEYS: &str = concat!(
    "SELECT f.id AS key_id, f.\"from\" AS column_name, f.\"table\" AS referenced_table, \
            coalesce(f.\"to\", (SELECT p.name FROM pragma_table_info(f.\"table\", t.schema) p \
                                WHERE p.pk = f.seq + 1), '') AS referenced_column, \
            f.on_update AS on_update, f.on_delete AS on_delete \
     FROM pragma_table_list t JOIN pragma_foreign_key_list(t.name, t.schema) f \
     WHERE t.name = ? AND ",
    user_relations!(),
    " ORDER BY f.id, f.seq"
);

#[derive(sqlx::FromRow)]
struct RelationRow {
    name: String,
    kind: String,
    without_rowid: bool,
    strict: bool,
}

#[derive(sqlx::FromRow)]
struct ColumnRow {
    name: String,
    data_type: String,
    nullable: bool,
    default_value: Option<String>,
    hidden: i64,
    primary_key: bool,
    foreign_key: bool,
}

#[derive(sqlx::FromRow)]
struct IndexRow {
    name: String,
    is_unique: bool,
    is_primary: bool,
    created: bool,
    column_name: Option<String>,
}

#[derive(sqlx::FromRow)]
struct ForeignKeyRow {
    key_id: i64,
    column_name: String,
    referenced_table: String,
    referenced_column: String,
    on_update: String,
    on_delete: String,
}

fn relation(row: RelationRow, writable: bool) -> RelationSummary {
    let is_view = row.kind == "view";
    let ordinary = row.kind == "table";
    let mut properties = Vec::new();
    if row.without_rowid {
        properties.push(Property::new("Without Rowid", "Yes"));
    }
    if row.strict {
        properties.push(Property::new("Strict", "Yes"));
    }
    RelationSummary {
        id: table_id(&row.name),
        name: row.name,
        kind: if is_view {
            RelationKind::View
        } else {
            RelationKind::Table
        },
        detail: (row.kind == "virtual").then(|| "virtual".to_owned()),
        rows: None,
        data_bytes: None,
        index_bytes: None,
        comment: None,
        properties,
        can_drop: writable,
        can_truncate: writable && !is_view,
        can_alter: writable && ordinary,
    }
}

/// `file` is the database file: one the OS does not let us write takes no changes.
pub(super) async fn schema(
    pool: &SqlitePool,
    file: &Path,
    id: &str,
) -> Result<SchemaStructure, DriverError> {
    if id != quote(SCHEMA) {
        return Err(DriverError::UnknownSchema(id.to_owned()));
    }
    let writable = std::fs::metadata(file).is_ok_and(|file| !file.permissions().readonly());
    let relations: Vec<RelationRow> = sqlx::query_as(RELATIONS).fetch_all(pool).await?;
    Ok(SchemaStructure {
        properties: Vec::new(),
        relations: relations
            .into_iter()
            .map(|row| relation(row, writable))
            .collect(),
        can_create: writable,
        support: DDL.support(),
    })
}

async fn target(pool: &SqlitePool, id: &str) -> Result<Target, DriverError> {
    let unknown = || DriverError::UnknownTable(id.to_owned());
    let name = table_name(id).ok_or_else(unknown)?;
    let kind: Option<String> = sqlx::query_scalar(TARGET)
        .bind(&name)
        .fetch_optional(pool)
        .await?;
    let kind = kind.ok_or_else(unknown)?;
    Ok(Target {
        ident: table_id(&name),
        schema: quote(SCHEMA),
        name,
        comment: None,
        noun: if kind == "view" { "VIEW" } else { "TABLE" },
        is_table: kind != "view",
    })
}

fn column(row: ColumnRow) -> ColumnStructure {
    let extra = match row.hidden {
        2 => Some("generated virtual"),
        3 => Some("generated stored"),
        _ => None,
    };
    ColumnStructure {
        values: None,
        generated: extra.is_some(),
        name: row.name,
        data_type: row.data_type,
        nullable: row.nullable,
        default: row.default_value,
        extra: extra.map(str::to_owned),
        comment: None,
        key: if row.primary_key {
            Some(ColumnKey::Primary)
        } else if row.foreign_key {
            Some(ColumnKey::Foreign)
        } else {
            None
        },
    }
}

pub(super) async fn table(pool: &SqlitePool, id: &str) -> Result<TableStructure, DriverError> {
    let name = target(pool, id).await?.name;
    let columns: Vec<ColumnRow> = sqlx::query_as(COLUMNS).bind(&name).fetch_all(pool).await?;
    let indexes: Vec<IndexRow> = sqlx::query_as(INDEXES).bind(&name).fetch_all(pool).await?;
    let keys: Vec<ForeignKeyRow> = sqlx::query_as(FOREIGN_KEYS)
        .bind(&name)
        .fetch_all(pool)
        .await?;
    let sql: Option<String> =
        sqlx::query_scalar("SELECT sql FROM sqlite_schema WHERE type = 'table' AND name = ?")
            .bind(&name)
            .fetch_optional(pool)
            .await?
            .flatten();
    Ok(TableStructure {
        checks: checks(&sql.unwrap_or_default(), &DIALECT)
            .into_iter()
            .map(|(name, condition)| CheckStructure {
                name,
                condition,
                can_drop: false,
            })
            .collect(),
        columns: columns.into_iter().map(column).collect(),
        indexes: structure::indexes(indexes.into_iter().map(|row| IndexColumn {
            name: row.name,
            unique: row.is_unique,
            primary: row.is_primary,
            method: None,
            can_drop: row.created,
            column: row.column_name.unwrap_or_else(|| "(expression)".to_owned()),
        })),
        foreign_keys: structure::foreign_keys(keys.into_iter().map(|row| KeyColumn {
            key: row.key_id.to_string(),
            name: None,
            column: row.column_name,
            references: table_id(&row.referenced_table),
            referenced_column: row.referenced_column,
            on_update: row.on_update,
            on_delete: row.on_delete,
        })),
    })
}

pub(super) const NO_SERVER: DriverError = DriverError::InvalidChange(
    "a SQLite database is a file, so there is no server to create one on",
);

#[async_trait]
impl Structures for Sqlite {
    fn ddl(&self) -> &'static Ddl {
        &DDL
    }

    async fn create_database(
        &self,
        _name: &str,
        _encoding: Option<&str>,
        _collation: Option<&str>,
    ) -> Result<String, DriverError> {
        Err(NO_SERVER)
    }

    async fn access_sql(&self, _change: &AccessChange) -> Result<String, DriverError> {
        Err(NO_USERS)
    }

    async fn schema_ident(&self, id: &str) -> Result<String, DriverError> {
        if id == quote(SCHEMA) {
            Ok(quote(SCHEMA))
        } else {
            Err(DriverError::UnknownSchema(id.to_owned()))
        }
    }

    async fn target(&self, id: &str) -> Result<Target, DriverError> {
        target(&self.pool, id).await
    }

    async fn columns(&self, target: &Target) -> Result<Vec<ColumnStructure>, DriverError> {
        let rows: Vec<ColumnRow> = sqlx::query_as(COLUMNS)
            .bind(&target.name)
            .fetch_all(&self.pool)
            .await?;
        Ok(rows.into_iter().map(column).collect())
    }

    async fn edit_column(
        &self,
        target: &Target,
        current: &ColumnStructure,
        to: &ColumnInput,
    ) -> Result<String, DriverError> {
        if structure::redefines(current, to) {
            return Err(structure::UNSUPPORTED);
        }
        Ok(format!(
            "ALTER TABLE {} RENAME COLUMN {} TO {};",
            target.ident,
            quote(&current.name),
            quote(&to.name)
        ))
    }

    /// The schema goes with the index, and the table must be named without it.
    fn add_index(&self, target: &Target, name: &str, unique: bool, columns: &str) -> String {
        let unique = if unique { "UNIQUE " } else { "" };
        format!(
            "CREATE {unique}INDEX {}.{name} ON {} ({columns});",
            target.schema,
            quote(&target.name)
        )
    }

    async fn drop_index(
        &self,
        target: &Target,
        name: &str,
        _cascade: bool,
    ) -> Result<String, DriverError> {
        Ok(format!("DROP INDEX {}.{};", target.schema, DDL.name(name)?))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(kind: &str) -> RelationRow {
        RelationRow {
            name: "orders".to_owned(),
            kind: kind.to_owned(),
            without_rowid: false,
            strict: false,
        }
    }

    #[test]
    fn says_what_can_change_by_the_kind_of_relation() {
        let allowed: Vec<_> = ["table", "view", "virtual"]
            .into_iter()
            .map(|kind| relation(row(kind), true))
            .map(|summary| (summary.can_drop, summary.can_truncate, summary.can_alter))
            .collect();

        assert_eq!(
            allowed,
            [
                (true, true, true),
                (true, false, false),
                (true, true, false)
            ]
        );
    }

    #[test]
    fn allows_nothing_in_a_file_that_cannot_be_written() {
        let summary = relation(row("table"), false);

        assert!(!summary.can_drop && !summary.can_truncate && !summary.can_alter);
    }
}
