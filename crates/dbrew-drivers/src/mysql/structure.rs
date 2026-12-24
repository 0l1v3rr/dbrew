use std::collections::HashSet;

use dbrew_core::{
    ColumnKey, ColumnStructure, Property, RelationKind, RelationSummary, SchemaStructure,
    StructureChange, TableStructure,
};
use sqlx::MySqlPool;

use super::{split_table_id, table_id};
use crate::DriverError;
use crate::sql::structure::{self, Ddl, IndexColumn, KeyColumn, Target};
use crate::sql::unquote;

// MySQL has no CASCADE that does anything, and it truncates one table per statement.
const DDL: Ddl = Ddl {
    quote: '`',
    truncate: "TRUNCATE TABLE",
    drops_several: true,
    truncates_several: false,
    alters_several: true,
    cascade: false,
};

const SCHEMA: &str = "SELECT DEFAULT_CHARACTER_SET_NAME AS charset, \
            DEFAULT_COLLATION_NAME AS collation, @@read_only AS server_read_only \
     FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?";

const RELATIONS: &str = "SELECT TABLE_NAME AS name, \
            TABLE_TYPE IN ('VIEW', 'SYSTEM VIEW') AS is_view, \
            CAST(TABLE_ROWS AS DOUBLE) AS row_estimate, \
            CAST(DATA_LENGTH AS DOUBLE) AS data_bytes, \
            CAST(INDEX_LENGTH AS DOUBLE) AS index_bytes, \
            TABLE_COMMENT AS comment, ENGINE AS engine, TABLE_COLLATION AS collation, \
            CAST(AUTO_INCREMENT AS CHAR) AS auto_increment, \
            CAST(CREATE_TIME AS CHAR) AS created, CAST(UPDATE_TIME AS CHAR) AS updated \
     FROM information_schema.TABLES \
     WHERE TABLE_TYPE <> 'SEQUENCE' AND TABLE_SCHEMA = ? \
     ORDER BY TABLE_NAME";

// What the account itself was granted, on everything, on the schema (a grant names it as a
// pattern) or on one table; an empty table name stands for all of them. An administrator sees
// the grants of every account in these tables, so they are narrowed to the current one.
const PRIVILEGES: &str = "SELECT p.privilege AS privilege, p.table_name AS table_name \
     FROM (SELECT PRIVILEGE_TYPE AS privilege, '' AS table_name, GRANTEE AS grantee \
           FROM information_schema.USER_PRIVILEGES \
           UNION ALL \
           SELECT PRIVILEGE_TYPE, '', GRANTEE FROM information_schema.SCHEMA_PRIVILEGES \
           WHERE ? LIKE TABLE_SCHEMA \
           UNION ALL \
           SELECT PRIVILEGE_TYPE, TABLE_NAME, GRANTEE FROM information_schema.TABLE_PRIVILEGES \
           WHERE TABLE_SCHEMA = ?) p \
     JOIN (SELECT SUBSTRING_INDEX(CURRENT_USER(), '@', -1) AS host, \
                  CURRENT_USER() AS account) u \
       ON p.grantee = CONCAT('''', LEFT(u.account, CHAR_LENGTH(u.account) \
                                        - CHAR_LENGTH(u.host) - 1), '''@''', u.host, '''') \
     WHERE p.privilege IN ('DROP', 'ALTER')";

const ROLES: &str = "SELECT COUNT(*) FROM information_schema.APPLICABLE_ROLES";

const TARGET: &str = "SELECT TABLE_TYPE IN ('VIEW', 'SYSTEM VIEW') AS is_view \
     FROM information_schema.TABLES \
     WHERE TABLE_TYPE <> 'SEQUENCE' AND TABLE_SCHEMA = ? AND TABLE_NAME = ?";

const COLUMNS: &str = "SELECT c.COLUMN_NAME AS name, c.COLUMN_TYPE AS data_type, \
            c.IS_NULLABLE = 'YES' AS nullable, c.COLUMN_DEFAULT AS default_value, \
            c.EXTRA AS extra, c.COLUMN_COMMENT AS comment, c.COLUMN_KEY = 'PRI' AS primary_key, \
            EXISTS (SELECT 1 FROM information_schema.KEY_COLUMN_USAGE f \
              WHERE f.TABLE_SCHEMA = c.TABLE_SCHEMA AND f.TABLE_NAME = c.TABLE_NAME \
              AND f.COLUMN_NAME = c.COLUMN_NAME AND f.REFERENCED_TABLE_NAME IS NOT NULL) \
              AS foreign_key \
     FROM information_schema.COLUMNS c \
     WHERE c.TABLE_SCHEMA = ? AND c.TABLE_NAME = ? \
     ORDER BY c.ORDINAL_POSITION";

// A part of a functional index has no column name.
const INDEXES: &str = "SELECT INDEX_NAME AS name, NON_UNIQUE = 0 AS is_unique, \
            COLUMN_NAME AS column_name, INDEX_TYPE AS method \
     FROM information_schema.STATISTICS \
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? \
     ORDER BY INDEX_NAME <> 'PRIMARY', INDEX_NAME, SEQ_IN_INDEX";

const FOREIGN_KEYS: &str = "SELECT k.CONSTRAINT_NAME AS name, k.COLUMN_NAME AS column_name, \
            k.REFERENCED_TABLE_SCHEMA AS referenced_schema, \
            k.REFERENCED_TABLE_NAME AS referenced_table, \
            k.REFERENCED_COLUMN_NAME AS referenced_column, \
            r.UPDATE_RULE AS on_update, r.DELETE_RULE AS on_delete \
     FROM information_schema.KEY_COLUMN_USAGE k \
     JOIN information_schema.REFERENTIAL_CONSTRAINTS r \
       ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.TABLE_NAME = k.TABLE_NAME \
      AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME \
     WHERE k.REFERENCED_TABLE_NAME IS NOT NULL AND k.TABLE_SCHEMA = ? AND k.TABLE_NAME = ? \
     ORDER BY k.CONSTRAINT_NAME, k.ORDINAL_POSITION";

#[derive(sqlx::FromRow)]
struct SchemaRow {
    charset: String,
    collation: String,
    server_read_only: bool,
}

#[derive(sqlx::FromRow)]
struct RelationRow {
    name: String,
    is_view: bool,
    row_estimate: Option<f64>,
    data_bytes: Option<f64>,
    index_bytes: Option<f64>,
    comment: String,
    engine: Option<String>,
    collation: Option<String>,
    auto_increment: Option<String>,
    created: Option<String>,
    updated: Option<String>,
}

#[derive(sqlx::FromRow)]
struct PrivilegeRow {
    privilege: String,
    table_name: String,
}

#[derive(sqlx::FromRow)]
struct TargetRow {
    is_view: bool,
}

#[derive(sqlx::FromRow)]
struct ColumnRow {
    name: String,
    data_type: String,
    nullable: bool,
    default_value: Option<String>,
    extra: String,
    comment: String,
    primary_key: bool,
    foreign_key: bool,
}

#[derive(sqlx::FromRow)]
struct IndexRow {
    name: String,
    is_unique: bool,
    column_name: Option<String>,
    method: String,
}

#[derive(sqlx::FromRow)]
struct ForeignKeyRow {
    name: String,
    column_name: String,
    referenced_schema: String,
    referenced_table: String,
    referenced_column: String,
    on_update: String,
    on_delete: String,
}

/// What the account may change in one schema. MySQL has no function to ask, so this reads the
/// grants. Privileges that come through a role are not in them: an account with roles counts as
/// allowed, and the server refuses what it may not do.
struct Privileges {
    writable: bool,
    has_roles: bool,
    granted: HashSet<(String, String)>,
}

impl Privileges {
    fn has(&self, privilege: &str, table: &str) -> bool {
        let granted = |table: &str| {
            self.granted
                .contains(&(privilege.to_owned(), table.to_owned()))
        };
        self.writable && (self.has_roles || granted("") || granted(table))
    }
}

async fn privileges(
    pool: &MySqlPool,
    schema: &str,
    writable: bool,
) -> Result<Privileges, DriverError> {
    let rows: Vec<PrivilegeRow> = sqlx::query_as(PRIVILEGES)
        .bind(schema)
        .bind(schema)
        .fetch_all(pool)
        .await?;
    // A server from before roles has no such table.
    let roles: i64 = sqlx::query_scalar(ROLES)
        .fetch_one(pool)
        .await
        .unwrap_or_default();
    Ok(Privileges {
        writable,
        has_roles: roles > 0,
        granted: rows
            .into_iter()
            .map(|row| (row.privilege, row.table_name))
            .collect(),
    })
}

fn filled(text: String) -> Option<String> {
    Some(text).filter(|text| !text.is_empty())
}

fn relation(schema: &str, row: RelationRow, privileges: &Privileges) -> RelationSummary {
    let properties = [
        ("Engine", row.engine),
        ("Collation", row.collation),
        ("Auto Increment", row.auto_increment),
        ("Created", row.created),
        ("Updated", row.updated),
    ]
    .into_iter()
    .filter_map(|(label, value)| Some(Property::new(label, value?)))
    .collect();
    let may_drop = privileges.has("DROP", &row.name);
    RelationSummary {
        id: table_id(schema, &row.name),
        kind: if row.is_view {
            RelationKind::View
        } else {
            RelationKind::Table
        },
        detail: None,
        rows: row.row_estimate,
        data_bytes: row.data_bytes,
        index_bytes: row.index_bytes,
        // MySQL writes "VIEW" where a view has no comment of its own.
        comment: filled(row.comment).filter(|_| !row.is_view),
        properties,
        can_drop: may_drop,
        can_truncate: may_drop && !row.is_view,
        can_drop_columns: !row.is_view && privileges.has("ALTER", &row.name),
        name: row.name,
    }
}

pub(super) async fn schema(pool: &MySqlPool, id: &str) -> Result<SchemaStructure, DriverError> {
    let unknown = || DriverError::UnknownSchema(id.to_owned());
    let name = unquote(id, DDL.quote).ok_or_else(unknown)?;
    let found: Option<SchemaRow> = sqlx::query_as(SCHEMA)
        .bind(&name)
        .fetch_optional(pool)
        .await?;
    let found = found.ok_or_else(unknown)?;
    let privileges = privileges(pool, &name, !found.server_read_only).await?;
    let relations: Vec<RelationRow> = sqlx::query_as(RELATIONS)
        .bind(&name)
        .fetch_all(pool)
        .await?;
    Ok(SchemaStructure {
        properties: vec![
            Property::new("Character Set", found.charset),
            Property::new("Collation", found.collation),
        ],
        relations: relations
            .into_iter()
            .map(|row| relation(&name, row, &privileges))
            .collect(),
        cascade: DDL.cascade,
    })
}

async fn target(pool: &MySqlPool, id: &str) -> Result<(Target, String, String), DriverError> {
    let unknown = || DriverError::UnknownTable(id.to_owned());
    let (schema, name) = split_table_id(id).ok_or_else(unknown)?;
    let row: Option<TargetRow> = sqlx::query_as(TARGET)
        .bind(&schema)
        .bind(&name)
        .fetch_optional(pool)
        .await?;
    let row = row.ok_or_else(unknown)?;
    let target = Target {
        ident: table_id(&schema, &name),
        noun: if row.is_view { "VIEW" } else { "TABLE" },
        is_table: !row.is_view,
    };
    Ok((target, schema, name))
}

async fn targets(pool: &MySqlPool, ids: &[String]) -> Result<Vec<Target>, DriverError> {
    let mut found = Vec::with_capacity(ids.len());
    for id in ids {
        found.push(target(pool, id).await?.0);
    }
    Ok(found)
}

fn column(row: ColumnRow) -> ColumnStructure {
    // MySQL 8 marks a default that is an expression; the default itself says as much.
    let extra = row.extra.replace("DEFAULT_GENERATED", "");
    ColumnStructure {
        name: row.name,
        data_type: row.data_type,
        nullable: row.nullable,
        // MariaDB writes NULL where a column has no default.
        default: row.default_value.filter(|value| value != "NULL"),
        extra: filled(extra.trim().to_owned()),
        comment: filled(row.comment),
        key: if row.primary_key {
            Some(ColumnKey::Primary)
        } else if row.foreign_key {
            Some(ColumnKey::Foreign)
        } else {
            None
        },
    }
}

pub(super) async fn table(pool: &MySqlPool, id: &str) -> Result<TableStructure, DriverError> {
    let (_, schema, name) = target(pool, id).await?;
    let columns: Vec<ColumnRow> = sqlx::query_as(COLUMNS)
        .bind(&schema)
        .bind(&name)
        .fetch_all(pool)
        .await?;
    let indexes: Vec<IndexRow> = sqlx::query_as(INDEXES)
        .bind(&schema)
        .bind(&name)
        .fetch_all(pool)
        .await?;
    let keys: Vec<ForeignKeyRow> = sqlx::query_as(FOREIGN_KEYS)
        .bind(&schema)
        .bind(&name)
        .fetch_all(pool)
        .await?;
    Ok(TableStructure {
        columns: columns.into_iter().map(column).collect(),
        indexes: structure::indexes(indexes.into_iter().map(|row| IndexColumn {
            primary: row.name == "PRIMARY",
            name: row.name,
            unique: row.is_unique,
            method: Some(row.method),
            column: row.column_name.unwrap_or_else(|| "(expression)".to_owned()),
        })),
        foreign_keys: structure::foreign_keys(keys.into_iter().map(|row| KeyColumn {
            key: row.name.clone(),
            name: Some(row.name),
            column: row.column_name,
            references: table_id(&row.referenced_schema, &row.referenced_table),
            referenced_column: row.referenced_column,
            on_update: row.on_update,
            on_delete: row.on_delete,
        })),
    })
}

pub(super) async fn change_sql(
    pool: &MySqlPool,
    change: &StructureChange,
) -> Result<String, DriverError> {
    match change {
        StructureChange::Drop { relations, cascade } => {
            DDL.drop(&targets(pool, relations).await?, *cascade)
        }
        StructureChange::Truncate { tables, cascade } => {
            DDL.truncate(&targets(pool, tables).await?, *cascade)
        }
        StructureChange::DropColumns {
            table,
            columns,
            cascade,
        } => DDL.drop_columns(&target(pool, table).await?.0, columns, *cascade),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn privileges(has_roles: bool, granted: &[(&str, &str)]) -> Privileges {
        Privileges {
            writable: true,
            has_roles,
            granted: granted
                .iter()
                .map(|(privilege, table)| ((*privilege).to_owned(), (*table).to_owned()))
                .collect(),
        }
    }

    fn relation_row(name: &str, is_view: bool) -> RelationRow {
        RelationRow {
            name: name.to_owned(),
            is_view,
            row_estimate: None,
            data_bytes: None,
            index_bytes: None,
            comment: if is_view { "VIEW" } else { "" }.to_owned(),
            engine: Some("InnoDB".to_owned()),
            collation: None,
            auto_increment: None,
            created: None,
            updated: None,
        }
    }

    fn allowed(summary: &RelationSummary) -> (bool, bool, bool) {
        (
            summary.can_drop,
            summary.can_truncate,
            summary.can_drop_columns,
        )
    }

    #[test]
    fn allows_what_was_granted_on_the_schema_or_on_the_table() {
        let granted = privileges(false, &[("DROP", ""), ("ALTER", "orders")]);

        let allowed: Vec<_> = ["orders", "customers"]
            .into_iter()
            .map(|name| allowed(&relation("shop", relation_row(name, false), &granted)))
            .collect();

        assert_eq!(allowed, [(true, true, true), (true, true, false)]);
    }

    #[test]
    fn allows_nothing_without_a_grant() {
        let granted = privileges(false, &[]);

        let summary = relation("shop", relation_row("orders", false), &granted);

        assert_eq!(allowed(&summary), (false, false, false));
    }

    #[test]
    fn leaves_the_answer_to_the_server_for_an_account_with_roles() {
        let granted = privileges(true, &[]);

        let summary = relation("shop", relation_row("orders", false), &granted);

        assert_eq!(allowed(&summary), (true, true, true));
    }

    #[test]
    fn allows_nothing_on_a_server_that_takes_no_writes() {
        let mut granted = privileges(false, &[("DROP", ""), ("ALTER", "")]);
        granted.writable = false;

        let summary = relation("shop", relation_row("orders", false), &granted);

        assert_eq!(allowed(&summary), (false, false, false));
    }

    #[test]
    fn only_drops_a_view_and_shows_no_comment_for_it() {
        let granted = privileges(false, &[("DROP", ""), ("ALTER", "")]);

        let summary = relation("shop", relation_row("revenue", true), &granted);

        assert_eq!(
            (allowed(&summary), summary.comment),
            ((true, false, false), None)
        );
    }

    #[test]
    fn cleans_up_what_the_catalog_says_about_a_column() {
        let row = ColumnRow {
            name: "created_at".to_owned(),
            data_type: "timestamp".to_owned(),
            nullable: true,
            default_value: Some("NULL".to_owned()),
            extra: "DEFAULT_GENERATED on update CURRENT_TIMESTAMP".to_owned(),
            comment: String::new(),
            primary_key: false,
            foreign_key: false,
        };

        let column = column(row);

        assert_eq!(
            (column.default, column.extra.as_deref(), column.comment),
            (None, Some("on update CURRENT_TIMESTAMP"), None)
        );
    }
}
