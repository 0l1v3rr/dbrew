use std::collections::HashSet;

use async_trait::async_trait;
use dbrew_core::{
    AccessChange, CheckStructure, ColumnInput, ColumnKey, ColumnStructure, DatabaseOptions,
    Property, RelationKind, RelationSummary, SchemaStructure, TableStructure,
};
use sqlx::MySqlPool;

use super::{DIALECT, Flavor, Mysql, access, error_number, quote, split_table_id, table_id};
use crate::DriverError;
use crate::sql::structure::{self, Comments, Ddl, IndexColumn, KeyColumn, Structures, Target};
use crate::sql::{take_quoted, unquote, unwrapped};

// MySQL has no CASCADE that does anything, and it truncates one table per statement.
pub(super) const DDL: Ddl = Ddl {
    dialect: &DIALECT,
    quote: '`',
    truncate: "TRUNCATE TABLE",
    drops_several: true,
    truncates_several: false,
    alters_several: true,
    cascade: false,
    // A truncate always starts the numbering again.
    restart_identity: false,
    comments: Comments::Inline,
    auto_increment: Some("AUTO_INCREMENT"),
    writes_null: true,
    renames_with_schema: true,
    backslashes: true,
    drop_foreign_key: Some("DROP FOREIGN KEY"),
    types: &[
        "bigint",
        "int",
        "smallint",
        "varchar(255)",
        "text",
        "boolean",
        "decimal(12,2)",
        "double",
        "date",
        "time",
        "datetime",
        "timestamp",
        "json",
        "char(36)",
        "blob",
    ],
};

/// What the server answers for a table `information_schema` does not have.
const UNKNOWN_TABLE: u16 = 1109;

/// The name MySQL gives the index of every primary key.
const PRIMARY: &str = "PRIMARY";

const KEPT_MYSQL: &str = "SELECT c.COLUMN_NAME AS name, c.COLUMN_TYPE AS data_type, \
            c.EXTRA AS extra, c.EXTRA LIKE '%auto_increment%' AS auto_increment, \
            CASE WHEN c.COLLATION_NAME <> t.TABLE_COLLATION THEN c.COLLATION_NAME END AS collation, \
            CAST(c.SRS_ID AS CHAR) AS srid, NULL AS check_clause \
     FROM information_schema.COLUMNS c \
     JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA \
          AND t.TABLE_NAME = c.TABLE_NAME \
     WHERE c.TABLE_SCHEMA = ? AND c.TABLE_NAME = ? AND c.COLUMN_NAME = ?";

// In MariaDB a check written with a column belongs to it, and has its name. Its JSON type is such
// a check on a text column.
const KEPT_MARIADB: &str = "SELECT c.COLUMN_NAME AS name, c.COLUMN_TYPE AS data_type, \
            c.EXTRA AS extra, c.EXTRA LIKE '%auto_increment%' AS auto_increment, \
            CASE WHEN c.COLLATION_NAME <> t.TABLE_COLLATION THEN c.COLLATION_NAME END AS collation, \
            CAST(NULL AS CHAR) AS srid, k.CHECK_CLAUSE AS check_clause \
     FROM information_schema.COLUMNS c \
     JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA \
          AND t.TABLE_NAME = c.TABLE_NAME \
     LEFT JOIN information_schema.CHECK_CONSTRAINTS k ON k.CONSTRAINT_SCHEMA = c.TABLE_SCHEMA \
          AND k.TABLE_NAME = c.TABLE_NAME AND k.CONSTRAINT_NAME = c.COLUMN_NAME \
          AND k.LEVEL = 'Column' \
     WHERE c.TABLE_SCHEMA = ? AND c.TABLE_NAME = ? AND c.COLUMN_NAME = ?";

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
     WHERE p.privilege IN ('CREATE', 'DROP', 'ALTER')";

const ROLES: &str = "SELECT COUNT(*) FROM information_schema.APPLICABLE_ROLES";

const TARGET: &str = "SELECT TABLE_TYPE IN ('VIEW', 'SYSTEM VIEW') AS is_view, \
            TABLE_COMMENT AS comment \
     FROM information_schema.TABLES \
     WHERE TABLE_TYPE <> 'SEQUENCE' AND TABLE_SCHEMA = ? AND TABLE_NAME = ?";

const COLUMNS: &str = "SELECT c.COLUMN_NAME AS name, c.DATA_TYPE AS type_name, c.COLUMN_TYPE AS data_type, \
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

const CHECKS_MYSQL: &str = "SELECT c.CONSTRAINT_NAME AS name, c.CHECK_CLAUSE AS condition_sql, \
            TRUE AS can_drop \
     FROM information_schema.CHECK_CONSTRAINTS c \
     JOIN information_schema.TABLE_CONSTRAINTS t \
       ON t.CONSTRAINT_SCHEMA = c.CONSTRAINT_SCHEMA AND t.CONSTRAINT_NAME = c.CONSTRAINT_NAME \
      AND t.CONSTRAINT_TYPE = 'CHECK' \
     WHERE t.TABLE_SCHEMA = ? AND t.TABLE_NAME = ? \
     ORDER BY c.CONSTRAINT_NAME";

// A check that was written with a column has its name and goes only with it.
const CHECKS_MARIADB: &str = "SELECT CONSTRAINT_NAME AS name, CHECK_CLAUSE AS condition_sql, \
            LEVEL = 'Table' AS can_drop \
     FROM information_schema.CHECK_CONSTRAINTS \
     WHERE CONSTRAINT_SCHEMA = ? AND TABLE_NAME = ? \
     ORDER BY CONSTRAINT_NAME";

#[derive(sqlx::FromRow)]
struct CheckRow {
    name: String,
    condition_sql: String,
    can_drop: bool,
}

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
    comment: String,
}

#[derive(sqlx::FromRow)]
struct ColumnRow {
    name: String,
    type_name: String,
    data_type: String,
    nullable: bool,
    default_value: Option<String>,
    extra: String,
    comment: String,
    primary_key: bool,
    foreign_key: bool,
}

#[derive(sqlx::FromRow)]
struct KeptRow {
    name: String,
    data_type: String,
    extra: String,
    auto_increment: bool,
    collation: Option<String>,
    srid: Option<String>,
    check_clause: Option<String>,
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
        can_alter: !row.is_view && privileges.has("ALTER", &row.name),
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
        can_create: privileges.has("CREATE", ""),
        support: DDL.support(),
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
        schema: quote(&schema),
        name: name.clone(),
        comment: filled(row.comment).filter(|_| !row.is_view),
        noun: if row.is_view { "VIEW" } else { "TABLE" },
        is_table: !row.is_view,
    };
    Ok((target, schema, name))
}

/// The values in `enum('a','b')` or `set('a','b')`.
pub(super) fn listed_values(data_type: &str) -> Option<Vec<String>> {
    let mut rest = data_type
        .strip_prefix("enum(")
        .or_else(|| data_type.strip_prefix("set("))?;
    let mut values = Vec::new();
    while let Some((value, after)) = take_quoted(rest, '\'') {
        values.push(value);
        rest = after.trim_start_matches(',');
    }
    Some(values)
}

/// The default of a column as SQL. MariaDB says it that way (and NULL for none); MySQL gives the
/// bare value, and marks an expression in `extra`.
fn default_sql(row: &ColumnRow, flavor: Flavor) -> Option<String> {
    let value = row.default_value.as_ref()?;
    if flavor == Flavor::Mariadb {
        return Some(value.clone()).filter(|value| value != "NULL");
    }
    if row.extra.contains("DEFAULT_GENERATED") {
        return Some(if value.starts_with("CURRENT_TIMESTAMP") {
            value.clone()
        } else {
            format!("({})", value.replace("\\'", "'"))
        });
    }
    let bare = matches!(
        row.type_name.as_str(),
        "tinyint"
            | "smallint"
            | "mediumint"
            | "int"
            | "bigint"
            | "decimal"
            | "float"
            | "double"
            | "year"
            | "bit"
            | "binary"
            | "varbinary"
    );
    Some(if bare {
        value.clone()
    } else {
        DDL.literal(value)
    })
}

fn column(row: ColumnRow, flavor: Flavor) -> ColumnStructure {
    let default = default_sql(&row, flavor);
    // MySQL 8 marks a default that is an expression; the default itself says as much.
    let extra = row.extra.replace("DEFAULT_GENERATED", "");
    ColumnStructure {
        values: listed_values(&row.data_type),
        generated: extra.to_ascii_uppercase().contains("GENERATED"),
        name: row.name,
        data_type: row.data_type,
        nullable: row.nullable,
        default,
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

/// MySQL escapes the quotes of a clause and puts parentheses around it.
fn check_condition(clause: &str, flavor: Flavor) -> String {
    match flavor {
        Flavor::Mysql => unwrapped(&clause.replace("\\'", "'"), &DIALECT).to_owned(),
        Flavor::Mariadb => clause.to_owned(),
    }
}

pub(super) async fn table(
    pool: &MySqlPool,
    flavor: Flavor,
    id: &str,
) -> Result<TableStructure, DriverError> {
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
    let checks: Result<Vec<CheckRow>, sqlx::Error> = sqlx::query_as(match flavor {
        Flavor::Mysql => CHECKS_MYSQL,
        Flavor::Mariadb => CHECKS_MARIADB,
    })
    .bind(&schema)
    .bind(&name)
    .fetch_all(pool)
    .await;
    let checks = match checks {
        Ok(checks) => checks,
        // A server from before checks has no such table.
        Err(error) if error_number(&error) == Some(UNKNOWN_TABLE) => Vec::new(),
        Err(error) => return Err(error.into()),
    };
    Ok(TableStructure {
        checks: checks
            .into_iter()
            .map(|row| CheckStructure {
                name: Some(row.name),
                condition: check_condition(&row.condition_sql, flavor),
                can_drop: row.can_drop,
            })
            .collect(),
        columns: columns.into_iter().map(|row| column(row, flavor)).collect(),
        indexes: structure::indexes(indexes.into_iter().map(|row| IndexColumn {
            primary: row.name == PRIMARY,
            name: row.name,
            unique: row.is_unique,
            method: Some(row.method),
            can_drop: true,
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

/// What a column has besides what the user can edit. `MODIFY` writes a column anew, so whatever
/// it does not repeat is lost.
fn kept(row: KeptRow, to: &ColumnInput) -> String {
    let mut sql = String::new();
    if row.auto_increment {
        sql.push_str(" AUTO_INCREMENT");
    }
    let extra = row.extra.to_ascii_lowercase();
    if let Some(start) = extra.find("on update ") {
        let end = |character: char| character == ',' || character.is_whitespace();
        let value = extra[start + "on update ".len()..].split(end).next();
        sql.push_str(" ON UPDATE ");
        sql.push_str(&value.unwrap_or_default().to_ascii_uppercase());
    }
    if extra.contains("invisible") {
        sql.push_str(" INVISIBLE");
    }
    if let Some(srid) = row.srid.filter(|_| to.data_type == row.data_type) {
        sql.push_str(&format!(" SRID {srid}"));
    }
    if let Some(check) = row.check_clause {
        sql.push_str(&format!(
            " CHECK ({})",
            check.replace(&quote(&row.name), &quote(&to.name))
        ));
    }
    sql
}

/// The collation to write after the type: the one the column has, when it is not the one it
/// would get from its table and the new type is text that does not name its own.
fn collation(collation: Option<&str>, data_type: &str) -> String {
    let name = data_type.to_ascii_lowercase();
    let text = [
        "char",
        "varchar",
        "tinytext",
        "text",
        "mediumtext",
        "longtext",
        "enum",
        "set",
    ]
    .iter()
    .any(|prefix| name.starts_with(prefix));
    let own =
        name.contains("collate") || name.contains("character set") || name.contains("charset");
    match collation {
        Some(collation) if text && !own => format!(" COLLATE {collation}"),
        _ => String::new(),
    }
}

const ENCODINGS: &str = "SELECT CHARACTER_SET_NAME AS encoding, COLLATION_NAME AS collation \
     FROM information_schema.COLLATION_CHARACTER_SET_APPLICABILITY \
     ORDER BY CHARACTER_SET_NAME, COLLATION_NAME";

const DATABASE_DEFAULTS: &str = "SELECT @@character_set_server, @@collation_server";

pub(super) async fn database_options(
    pool: &MySqlPool,
    shows_every_database: bool,
) -> Result<DatabaseOptions, DriverError> {
    let rows: Vec<(String, String)> = sqlx::query_as(ENCODINGS).fetch_all(pool).await?;
    let (default_encoding, default_collation) =
        sqlx::query_as(DATABASE_DEFAULTS).fetch_one(pool).await?;
    Ok(DatabaseOptions {
        encodings: structure::encodings(rows),
        default_encoding,
        default_collation,
        shows_every_database,
    })
}

fn create_database(
    name: &str,
    encoding: Option<&str>,
    collation: Option<&str>,
) -> Result<String, DriverError> {
    let mut sql = format!("CREATE DATABASE {name}");
    for (clause, value) in [("CHARACTER SET", encoding), ("COLLATE", collation)] {
        let Some(value) = value else { continue };
        // Both are written without quotes, so only a plain word may go in.
        if value.is_empty() || !value.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
            return Err(DriverError::InvalidChange(
                "an encoding and a collation are names like utf8mb4 and utf8mb4_bin",
            ));
        }
        sql.push_str(&format!(" {clause} {value}"));
    }
    sql.push(';');
    Ok(sql)
}

#[async_trait]
impl Structures for Mysql {
    fn ddl(&self) -> &'static Ddl {
        &DDL
    }

    async fn create_database(
        &self,
        name: &str,
        encoding: Option<&str>,
        collation: Option<&str>,
    ) -> Result<String, DriverError> {
        create_database(name, encoding, collation)
    }

    async fn access_sql(&self, change: &AccessChange) -> Result<String, DriverError> {
        access::change_sql(&self.pool, self.flavor, change).await
    }

    async fn schema_ident(&self, id: &str) -> Result<String, DriverError> {
        let unknown = || DriverError::UnknownSchema(id.to_owned());
        let name = unquote(id, DDL.quote).ok_or_else(unknown)?;
        let found: Option<SchemaRow> = sqlx::query_as(SCHEMA)
            .bind(&name)
            .fetch_optional(&self.pool)
            .await?;
        found.map(|_| quote(&name)).ok_or_else(unknown)
    }

    async fn target(&self, id: &str) -> Result<Target, DriverError> {
        Ok(target(&self.pool, id).await?.0)
    }

    async fn columns(&self, target: &Target) -> Result<Vec<ColumnStructure>, DriverError> {
        let schema = unquote(&target.schema, DDL.quote);
        let rows: Vec<ColumnRow> = sqlx::query_as(COLUMNS)
            .bind(schema)
            .bind(&target.name)
            .fetch_all(&self.pool)
            .await?;
        Ok(rows
            .into_iter()
            .map(|row| column(row, self.flavor))
            .collect())
    }

    async fn edit_column(
        &self,
        target: &Target,
        current: &ColumnStructure,
        to: &ColumnInput,
    ) -> Result<String, DriverError> {
        let table = &target.ident;
        let (old, new) = (quote(&current.name), quote(&to.name));
        if !structure::redefines(current, to) {
            return Ok(format!("ALTER TABLE {table} RENAME COLUMN {old} TO {new};"));
        }
        let row: KeptRow = sqlx::query_as(match self.flavor {
            Flavor::Mysql => KEPT_MYSQL,
            Flavor::Mariadb => KEPT_MARIADB,
        })
        .bind(unquote(&target.schema, DDL.quote))
        .bind(&target.name)
        .bind(&current.name)
        .fetch_one(&self.pool)
        .await?;
        let to = ColumnInput {
            // It is in `kept` when the column has it.
            auto_increment: false,
            ..to.clone()
        };
        let collation = collation(row.collation.as_deref(), &to.data_type);
        let kept = kept(row, &to);
        let definition = DDL.definition(
            &ColumnInput {
                data_type: format!("{}{collation}", to.data_type),
                ..to
            },
            &kept,
        );
        Ok(if old == new {
            format!("ALTER TABLE {table} MODIFY COLUMN {old} {definition};")
        } else {
            format!("ALTER TABLE {table} CHANGE COLUMN {old} {new} {definition};")
        })
    }

    /// `ALTER TABLE` instead of `CREATE INDEX`: it needs the privilege every other change needs.
    fn add_index(&self, target: &Target, name: &str, unique: bool, columns: &str) -> String {
        let unique = if unique { "UNIQUE " } else { "" };
        format!(
            "ALTER TABLE {} ADD {unique}INDEX {name} ({columns});",
            target.ident
        )
    }

    async fn drop_index(
        &self,
        target: &Target,
        name: &str,
        _cascade: bool,
    ) -> Result<String, DriverError> {
        let table = &target.ident;
        Ok(if name == PRIMARY {
            format!("ALTER TABLE {table} DROP PRIMARY KEY;")
        } else {
            format!("ALTER TABLE {table} DROP INDEX {};", DDL.name(name)?)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creates_a_database_with_the_options_that_were_picked() {
        let cases = [
            (None, None, "CREATE DATABASE `shop`;"),
            (
                Some("latin1"),
                Some("latin1_bin"),
                "CREATE DATABASE `shop` CHARACTER SET latin1 COLLATE latin1_bin;",
            ),
            (
                None,
                Some("utf8mb4_bin"),
                "CREATE DATABASE `shop` COLLATE utf8mb4_bin;",
            ),
        ];
        for (encoding, collation, expected) in cases {
            assert_eq!(
                create_database("`shop`", encoding, collation).as_deref(),
                Ok(expected)
            );
        }
    }

    #[test]
    fn refuses_an_encoding_that_is_more_than_a_name() {
        for encoding in ["", "utf8; DROP DATABASE shop", "utf8 COLLATE x"] {
            let sql = create_database("`shop`", Some(encoding), None);

            assert!(
                matches!(sql, Err(DriverError::InvalidChange(_))),
                "{encoding:?}"
            );
        }
    }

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
        (summary.can_drop, summary.can_truncate, summary.can_alter)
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
            type_name: "timestamp".to_owned(),
            data_type: "timestamp".to_owned(),
            nullable: true,
            default_value: Some("NULL".to_owned()),
            extra: "DEFAULT_GENERATED on update CURRENT_TIMESTAMP".to_owned(),
            comment: String::new(),
            primary_key: false,
            foreign_key: false,
        };

        let column = column(row, Flavor::Mariadb);

        assert_eq!(
            (column.default, column.extra.as_deref(), column.comment),
            (None, Some("on update CURRENT_TIMESTAMP"), None)
        );
    }

    #[test]
    fn writes_the_default_mysql_reports_as_sql() {
        let cases = [
            ("varchar", "it's", "", "'it''s'"),
            ("int", "5", "", "5"),
            ("bit", "b'101'", "", "b'101'"),
            ("varbinary", "0x61", "", "0x61"),
            ("date", "2020-01-01", "", "'2020-01-01'"),
            (
                "datetime",
                "CURRENT_TIMESTAMP(3)",
                "DEFAULT_GENERATED",
                "CURRENT_TIMESTAMP(3)",
            ),
            (
                "varchar",
                "concat(_latin1\\'x\\')",
                "DEFAULT_GENERATED",
                "(concat(_latin1'x'))",
            ),
        ];

        for (type_name, value, extra, expected) in cases {
            let row = ColumnRow {
                name: "a".to_owned(),
                type_name: type_name.to_owned(),
                data_type: type_name.to_owned(),
                nullable: true,
                default_value: Some(value.to_owned()),
                extra: extra.to_owned(),
                comment: String::new(),
                primary_key: false,
                foreign_key: false,
            };
            assert_eq!(
                default_sql(&row, Flavor::Mysql).as_deref(),
                Some(expected),
                "{value}"
            );
        }
    }

    #[test]
    fn keeps_a_collation_only_on_text_that_names_none() {
        let bin = Some("utf8mb4_bin");

        assert_eq!(
            [
                collation(bin, "varchar(10)"),
                collation(bin, "int"),
                collation(bin, "text COLLATE utf8mb4_general_ci"),
                collation(None, "text"),
            ],
            [" COLLATE utf8mb4_bin", "", "", ""]
        );
    }

    #[test]
    fn reads_the_values_of_an_enum_and_a_set() {
        let cases = [
            ("enum('a','it''s','b,c')", Some(vec!["a", "it's", "b,c"])),
            ("set('x')", Some(vec!["x"])),
            ("varchar(20)", None),
        ];

        for (data_type, expected) in cases {
            let expected =
                expected.map(|values| values.into_iter().map(str::to_owned).collect::<Vec<_>>());
            assert_eq!(listed_values(data_type), expected, "{data_type}");
        }
    }
}
