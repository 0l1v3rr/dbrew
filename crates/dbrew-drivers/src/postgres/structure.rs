use dbrew_core::{
    ColumnKey, ColumnStructure, ForeignKeyStructure, IndexStructure, Property, RelationKind,
    RelationSummary, SchemaStructure, StructureChange, TableStructure,
};
use sqlx::PgPool;

use super::relation_detail;
use crate::DriverError;
use crate::sql::structure::{Ddl, Target};

const DDL: Ddl = Ddl {
    quote: '"',
    truncate: "TRUNCATE TABLE",
    drops_several: true,
    truncates_several: true,
    alters_several: true,
    cascade: true,
};

const SCHEMA: &str = "SELECT pg_get_userbyid(n.nspowner)::text AS owner, \
            obj_description(n.oid, 'pg_namespace') AS comment, \
            pg_is_in_recovery() OR current_setting('default_transaction_read_only')::bool \
              AS read_only \
     FROM pg_namespace n WHERE quote_ident(n.nspname) = $1";

// Dropping takes the owner of the relation or of its schema, changing its columns the owner of
// the relation. `pg_has_role` is also true for a superuser.
const RELATIONS: &str = "SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS id, \
            c.relname::text AS name, c.relkind::text AS kind, c.relispartition AS partition, \
            CASE WHEN c.relkind <> 'v' AND c.reltuples >= 0 THEN c.reltuples::float8 END \
              AS row_estimate, \
            CASE WHEN c.relkind IN ('r', 'm') THEN pg_table_size(c.oid)::float8 END \
              AS data_bytes, \
            CASE WHEN c.relkind IN ('r', 'm') THEN pg_indexes_size(c.oid)::float8 END \
              AS index_bytes, \
            obj_description(c.oid, 'pg_class') AS comment, \
            pg_get_userbyid(c.relowner)::text AS owner, s.spcname::text AS tablespace, \
            c.relrowsecurity AS row_security, \
            pg_has_role(c.relowner, 'USAGE') AS owned, \
            pg_has_role(n.nspowner, 'USAGE') AS schema_owned, \
            has_table_privilege(c.oid, 'TRUNCATE') AS may_truncate \
     FROM pg_class c \
     JOIN pg_namespace n ON n.oid = c.relnamespace \
     LEFT JOIN pg_tablespace s ON s.oid = c.reltablespace \
     WHERE c.relkind IN ('r', 'p', 'f', 'v', 'm') AND quote_ident(n.nspname) = $1 \
     ORDER BY c.relname";

const TARGET: &str = "SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS ident, \
            c.relkind::text AS kind \
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace \
     WHERE c.oid = to_regclass($1) AND c.relkind IN ('r', 'p', 'f', 'v', 'm')";

const COLUMNS: &str = "SELECT a.attname::text AS name, \
            format_type(a.atttypid, a.atttypmod) AS data_type, NOT a.attnotnull AS nullable, \
            pg_get_expr(d.adbin, d.adrelid) AS default_value, \
            a.attidentity::text AS identity, a.attgenerated::text AS generated, \
            col_description(a.attrelid, a.attnum) AS comment, \
            EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = a.attrelid \
                    AND k.contype = 'p' AND a.attnum = ANY (k.conkey)) AS primary_key, \
            EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = a.attrelid \
                    AND k.contype = 'f' AND a.attnum = ANY (k.conkey)) AS foreign_key \
     FROM pg_attribute a \
     LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum \
     WHERE a.attrelid = to_regclass($1) AND a.attnum > 0 AND NOT a.attisdropped \
     ORDER BY a.attnum";

// A part of an index that is an expression is written out, like a column name.
const INDEXES: &str = "SELECT i.relname::text AS name, x.indisunique AS is_unique, \
            x.indisprimary AS is_primary, m.amname::text AS method, \
            ARRAY(SELECT pg_get_indexdef(x.indexrelid, part, true) \
                  FROM generate_series(1, x.indnkeyatts) AS part ORDER BY part) AS columns \
     FROM pg_index x \
     JOIN pg_class i ON i.oid = x.indexrelid \
     JOIN pg_am m ON m.oid = i.relam \
     WHERE x.indrelid = to_regclass($1) \
     ORDER BY x.indisprimary DESC, i.relname";

const FOREIGN_KEYS: &str = "SELECT k.conname::text AS name, \
            quote_ident(rn.nspname) || '.' || quote_ident(rc.relname) AS references_id, \
            ARRAY(SELECT a.attname::text \
                  FROM unnest(k.conkey) WITH ORDINALITY AS key(attnum, position) \
                  JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = key.attnum \
                  ORDER BY key.position) AS columns, \
            ARRAY(SELECT a.attname::text \
                  FROM unnest(k.confkey) WITH ORDINALITY AS key(attnum, position) \
                  JOIN pg_attribute a ON a.attrelid = k.confrelid AND a.attnum = key.attnum \
                  ORDER BY key.position) AS referenced_columns, \
            k.confupdtype::text AS on_update, k.confdeltype::text AS on_delete \
     FROM pg_constraint k \
     JOIN pg_class rc ON rc.oid = k.confrelid \
     JOIN pg_namespace rn ON rn.oid = rc.relnamespace \
     WHERE k.contype = 'f' AND k.conrelid = to_regclass($1) \
     ORDER BY k.conname";

#[derive(sqlx::FromRow)]
struct SchemaRow {
    owner: Option<String>,
    comment: Option<String>,
    read_only: bool,
}

#[derive(sqlx::FromRow)]
struct RelationRow {
    id: String,
    name: String,
    kind: String,
    partition: bool,
    row_estimate: Option<f64>,
    data_bytes: Option<f64>,
    index_bytes: Option<f64>,
    comment: Option<String>,
    owner: Option<String>,
    tablespace: Option<String>,
    row_security: bool,
    owned: bool,
    schema_owned: bool,
    may_truncate: bool,
}

#[derive(sqlx::FromRow)]
struct TargetRow {
    ident: String,
    kind: String,
}

#[derive(sqlx::FromRow)]
struct ColumnRow {
    name: String,
    data_type: String,
    nullable: bool,
    default_value: Option<String>,
    identity: String,
    generated: String,
    comment: Option<String>,
    primary_key: bool,
    foreign_key: bool,
}

#[derive(sqlx::FromRow)]
struct IndexRow {
    name: String,
    is_unique: bool,
    is_primary: bool,
    method: String,
    columns: Vec<String>,
}

#[derive(sqlx::FromRow)]
struct ForeignKeyRow {
    name: String,
    references_id: String,
    columns: Vec<String>,
    referenced_columns: Vec<String>,
    on_update: String,
    on_delete: String,
}

fn relation(row: RelationRow, read_only: bool) -> RelationSummary {
    let is_view = matches!(row.kind.as_str(), "v" | "m");
    let is_table = matches!(row.kind.as_str(), "r" | "p");
    let writable = !read_only;
    let mut properties = Vec::new();
    if let Some(owner) = row.owner {
        properties.push(Property::new("Owner", owner));
    }
    if let Some(tablespace) = row.tablespace {
        properties.push(Property::new("Tablespace", tablespace));
    }
    if row.row_security {
        properties.push(Property::new("Row Security", "Enabled"));
    }
    RelationSummary {
        detail: relation_detail(&row.kind, row.partition).map(str::to_owned),
        id: row.id,
        name: row.name,
        kind: if is_view {
            RelationKind::View
        } else {
            RelationKind::Table
        },
        rows: row.row_estimate,
        data_bytes: row.data_bytes,
        index_bytes: row.index_bytes,
        comment: row.comment,
        properties,
        can_drop: writable && (row.owned || row.schema_owned),
        can_truncate: writable && row.may_truncate && is_table,
        can_drop_columns: writable && row.owned && is_table,
    }
}

pub(super) async fn schema(pool: &PgPool, schema: &str) -> Result<SchemaStructure, DriverError> {
    let found: Option<SchemaRow> = sqlx::query_as(SCHEMA)
        .bind(schema)
        .fetch_optional(pool)
        .await?;
    let found = found.ok_or_else(|| DriverError::UnknownSchema(schema.to_owned()))?;
    let relations: Vec<RelationRow> = sqlx::query_as(RELATIONS)
        .bind(schema)
        .fetch_all(pool)
        .await?;
    let mut properties = Vec::new();
    if let Some(owner) = found.owner {
        properties.push(Property::new("Owner", owner));
    }
    if let Some(comment) = found.comment {
        properties.push(Property::new("Comment", comment));
    }
    Ok(SchemaStructure {
        properties,
        relations: relations
            .into_iter()
            .map(|row| relation(row, found.read_only))
            .collect(),
        cascade: DDL.cascade,
    })
}

async fn target(pool: &PgPool, id: &str) -> Result<Target, DriverError> {
    let row: Option<TargetRow> = sqlx::query_as(TARGET).bind(id).fetch_optional(pool).await?;
    let row = row.ok_or_else(|| DriverError::UnknownTable(id.to_owned()))?;
    Ok(Target {
        ident: row.ident,
        noun: match row.kind.as_str() {
            "v" => "VIEW",
            "m" => "MATERIALIZED VIEW",
            "f" => "FOREIGN TABLE",
            _ => "TABLE",
        },
        is_table: matches!(row.kind.as_str(), "r" | "p"),
    })
}

async fn targets(pool: &PgPool, ids: &[String]) -> Result<Vec<Target>, DriverError> {
    let mut found = Vec::with_capacity(ids.len());
    for id in ids {
        found.push(target(pool, id).await?);
    }
    Ok(found)
}

fn column(row: ColumnRow) -> ColumnStructure {
    let extra = match (row.identity.as_str(), row.generated.as_str()) {
        ("a", _) => Some("identity always"),
        ("d", _) => Some("identity by default"),
        (_, "s") => Some("generated stored"),
        (_, "v") => Some("generated virtual"),
        _ => None,
    };
    ColumnStructure {
        name: row.name,
        data_type: row.data_type,
        nullable: row.nullable,
        default: row.default_value,
        extra: extra.map(str::to_owned),
        comment: row.comment,
        key: if row.primary_key {
            Some(ColumnKey::Primary)
        } else if row.foreign_key {
            Some(ColumnKey::Foreign)
        } else {
            None
        },
    }
}

/// The rule of a foreign key as SQL writes it, from its letter in `pg_constraint`.
fn rule(letter: &str) -> &'static str {
    match letter {
        "r" => "RESTRICT",
        "c" => "CASCADE",
        "n" => "SET NULL",
        "d" => "SET DEFAULT",
        _ => "NO ACTION",
    }
}

pub(super) async fn table(pool: &PgPool, table: &str) -> Result<TableStructure, DriverError> {
    target(pool, table).await?;
    let columns: Vec<ColumnRow> = sqlx::query_as(COLUMNS).bind(table).fetch_all(pool).await?;
    let indexes: Vec<IndexRow> = sqlx::query_as(INDEXES).bind(table).fetch_all(pool).await?;
    let keys: Vec<ForeignKeyRow> = sqlx::query_as(FOREIGN_KEYS)
        .bind(table)
        .fetch_all(pool)
        .await?;
    Ok(TableStructure {
        columns: columns.into_iter().map(column).collect(),
        indexes: indexes
            .into_iter()
            .map(|row| IndexStructure {
                name: row.name,
                columns: row.columns,
                unique: row.is_unique,
                primary: row.is_primary,
                method: Some(row.method),
            })
            .collect(),
        foreign_keys: keys
            .into_iter()
            .map(|row| ForeignKeyStructure {
                name: Some(row.name),
                columns: row.columns,
                references: row.references_id,
                referenced_columns: row.referenced_columns,
                on_update: rule(&row.on_update).to_owned(),
                on_delete: rule(&row.on_delete).to_owned(),
            })
            .collect(),
    })
}

pub(super) async fn change_sql(
    pool: &PgPool,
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
        } => DDL.drop_columns(&target(pool, table).await?, columns, *cascade),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn relation_row(kind: &str) -> RelationRow {
        RelationRow {
            id: "public.orders".to_owned(),
            name: "orders".to_owned(),
            kind: kind.to_owned(),
            partition: false,
            row_estimate: None,
            data_bytes: None,
            index_bytes: None,
            comment: None,
            owner: Some("shop".to_owned()),
            tablespace: None,
            row_security: false,
            owned: true,
            schema_owned: false,
            may_truncate: true,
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
    fn lets_the_owner_change_a_table_but_only_drop_a_view() {
        let allowed: Vec<_> = ["r", "v", "m", "f"]
            .into_iter()
            .map(|kind| allowed(&relation(relation_row(kind), false)))
            .collect();

        assert_eq!(
            allowed,
            [
                (true, true, true),
                (true, false, false),
                (true, false, false),
                (true, false, false)
            ]
        );
    }

    #[test]
    fn lets_the_owner_of_the_schema_drop_a_table_of_someone_else() {
        let mut row = relation_row("r");
        row.owned = false;
        row.schema_owned = true;
        row.may_truncate = false;

        let summary = relation(row, false);

        assert_eq!(allowed(&summary), (true, false, false));
    }

    #[test]
    fn allows_nothing_on_a_server_that_takes_no_writes() {
        let summary = relation(relation_row("r"), true);

        assert_eq!(allowed(&summary), (false, false, false));
    }

    #[test]
    fn names_the_identity_and_the_generated_columns() {
        let row = |identity: &str, generated: &str| ColumnRow {
            name: "id".to_owned(),
            data_type: "bigint".to_owned(),
            nullable: false,
            default_value: None,
            identity: identity.to_owned(),
            generated: generated.to_owned(),
            comment: None,
            primary_key: false,
            foreign_key: false,
        };

        let extras: Vec<_> = [("a", ""), ("d", ""), ("", "s"), ("", "")]
            .into_iter()
            .map(|(identity, generated)| column(row(identity, generated)).extra)
            .collect();

        assert_eq!(
            extras,
            [
                Some("identity always".to_owned()),
                Some("identity by default".to_owned()),
                Some("generated stored".to_owned()),
                None
            ]
        );
    }
}
