use async_trait::async_trait;
use dbrew_core::{
    AccessGrid, ColumnDetails, ColumnKey, ConnectionConfig, ConnectionSecrets, DataKind,
    DatabaseOptions, Endpoint, ForeignKey, QueryResult, RowChange, SchemaNode, SchemaNodeKind,
    SchemaObjects, SchemaStructure, StructureChange, TableDetails, TablePage, TableQuery,
    TableStructure, UserList,
};
use sqlx::postgres::{PgConnectOptions, PgPoolOptions, PgSslMode};
use sqlx::{ConnectOptions, Connection, PgPool};

use crate::sql::{self, Catalog, Dialect, Escapes, connect_error};
use crate::{CONNECT_TIMEOUT, Driver, DriverError, KeyDriver, NO_KEYS, SqlDriver};

mod access;
mod objects;
mod query;
mod structure;
mod table;

macro_rules! user_schemas {
    () => {
        "n.nspname <> 'information_schema' AND n.nspname !~ '^pg_'"
    };
}

const SCHEMAS: &str = concat!(
    "SELECT quote_ident(n.nspname) AS id, n.nspname::text AS name \
     FROM pg_namespace n WHERE ",
    user_schemas!(),
    " ORDER BY n.nspname"
);

const RELATIONS: &str = concat!(
    "SELECT quote_ident(n.nspname) AS schema_id, quote_ident(c.relname) AS ident, \
            c.relname::text AS name, c.relkind::text AS kind, c.relispartition AS partition \
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace \
     WHERE c.relkind IN ('r', 'p', 'f', 'v', 'm') AND ",
    user_schemas!(),
    " ORDER BY c.relname"
);

const COLUMNS: &str = concat!(
    "SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS relation_id, \
            quote_ident(a.attname) AS ident, a.attname::text AS name, \
            format_type(a.atttypid, a.atttypmod) AS data_type, \
            t.typcategory::text AS category, t.typname::text AS type_name, \
            EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid \
                    AND k.contype = 'p' AND a.attnum = ANY (k.conkey)) AS primary_key, \
            EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid \
                    AND k.contype = 'f' AND a.attnum = ANY (k.conkey)) AS foreign_key \
     FROM pg_attribute a \
     JOIN pg_class c ON c.oid = a.attrelid \
     JOIN pg_namespace n ON n.oid = c.relnamespace \
     JOIN pg_type t ON t.oid = a.atttypid \
     WHERE a.attnum > 0 AND NOT a.attisdropped \
       AND c.relkind IN ('r', 'p', 'f', 'v', 'm') AND ",
    user_schemas!(),
    " ORDER BY a.attrelid, a.attnum"
);

// Functions that belong to an extension are left out: they are not the user's schema.
const FUNCTIONS: &str = concat!(
    "SELECT quote_ident(n.nspname) AS schema_id, \
            format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) AS id, \
            p.proname::text AS name, pg_get_function_result(p.oid) AS result \
     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace \
     WHERE p.prokind IN ('f', 'p') AND ",
    user_schemas!(),
    "  AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass \
                       AND d.objid = p.oid AND d.deptype = 'e') \
     ORDER BY p.proname, id"
);

// A partition repeats the keys of its parent: those copies are left out. A key is unique when a
// whole unique index lies inside its columns.
const FOREIGN_KEYS: &str = concat!(
    "SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS table_id, \
            quote_ident(rn.nspname) || '.' || quote_ident(rc.relname) AS references_id, \
            ARRAY(SELECT a.attname::text \
                  FROM unnest(k.conkey) WITH ORDINALITY AS key(attnum, position) \
                  JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = key.attnum \
                  ORDER BY key.position) AS columns, \
            ARRAY(SELECT a.attname::text \
                  FROM unnest(k.confkey) WITH ORDINALITY AS key(attnum, position) \
                  JOIN pg_attribute a ON a.attrelid = k.confrelid AND a.attnum = key.attnum \
                  ORDER BY key.position) AS referenced_columns, \
            EXISTS (SELECT 1 FROM pg_index i \
                    WHERE i.indrelid = k.conrelid AND i.indisunique \
                      AND i.indpred IS NULL AND i.indexprs IS NULL \
                      AND (i.indkey::int2[])[0:i.indnkeyatts - 1] <@ k.conkey) AS is_unique, \
            EXISTS (SELECT 1 FROM pg_attribute a \
                    WHERE a.attrelid = k.conrelid AND a.attnum = ANY (k.conkey) \
                      AND NOT a.attnotnull) AS nullable \
     FROM pg_constraint k \
     JOIN pg_class c ON c.oid = k.conrelid \
     JOIN pg_namespace n ON n.oid = c.relnamespace \
     JOIN pg_class rc ON rc.oid = k.confrelid \
     JOIN pg_namespace rn ON rn.oid = rc.relnamespace \
     WHERE k.contype = 'f' AND k.conparentid = 0 AND ",
    user_schemas!(),
    " ORDER BY table_id, k.conname"
);

// Partial indexes are left out: they find only some rows.
const TABLE_DETAILS: &str = concat!(
    "SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS table_id, \
            CASE WHEN c.reltuples >= 0 THEN c.reltuples::float8 END AS row_estimate, \
            a.attname::text AS name, NOT a.attnotnull AS nullable, \
            EXISTS (SELECT 1 FROM pg_index i \
                    WHERE i.indrelid = c.oid AND i.indisunique AND i.indpred IS NULL \
                      AND i.indnkeyatts = 1 AND i.indkey[0] = a.attnum) AS is_unique, \
            EXISTS (SELECT 1 FROM pg_index i \
                    WHERE i.indrelid = c.oid AND i.indpred IS NULL \
                      AND i.indkey[0] = a.attnum) AS indexed \
     FROM pg_attribute a \
     JOIN pg_class c ON c.oid = a.attrelid \
     JOIN pg_namespace n ON n.oid = c.relnamespace \
     WHERE a.attnum > 0 AND NOT a.attisdropped AND c.relkind IN ('r', 'p', 'f') AND ",
    user_schemas!(),
    " ORDER BY table_id, a.attnum"
);

#[derive(sqlx::FromRow)]
struct DetailRow {
    table_id: String,
    row_estimate: Option<f64>,
    name: String,
    nullable: bool,
    is_unique: bool,
    indexed: bool,
}

#[derive(sqlx::FromRow)]
struct ForeignKeyRow {
    table_id: String,
    references_id: String,
    columns: Vec<String>,
    referenced_columns: Vec<String>,
    is_unique: bool,
    nullable: bool,
}

#[derive(sqlx::FromRow)]
struct SchemaRow {
    id: String,
    name: String,
}

#[derive(sqlx::FromRow)]
struct RelationRow {
    schema_id: String,
    ident: String,
    name: String,
    kind: String,
    partition: bool,
}

#[derive(sqlx::FromRow)]
struct ColumnRow {
    relation_id: String,
    ident: String,
    name: String,
    data_type: String,
    category: String,
    type_name: String,
    primary_key: bool,
    foreign_key: bool,
}

#[derive(sqlx::FromRow)]
struct FunctionRow {
    schema_id: String,
    id: String,
    name: String,
    result: Option<String>,
}

pub(crate) struct Postgres {
    pool: PgPool,
    runs: sql::Runs<i32>,
}

pub(crate) async fn connect(
    config: &ConnectionConfig,
    secrets: &ConnectionSecrets,
) -> Result<Postgres, DriverError> {
    let Endpoint::Server(server) = &config.endpoint else {
        return Err(DriverError::InvalidSettings(
            "PostgreSQL needs a host and a port",
        ));
    };
    let mut options = PgConnectOptions::new_without_pgpass()
        .host(&server.host)
        .port(server.port)
        .ssl_mode(PgSslMode::Prefer)
        .application_name("DBrew");
    if let Some(user) = config.text("user") {
        options = options.username(user);
    }
    if let Some(database) = config.text("database") {
        options = options.database(database);
    }
    if let Some(password) = secrets.get("password") {
        options = options.password(password);
    }

    // The pool keeps retrying a refused connection until it times out, which hides the reason.
    // One plain connection first fails at once with the real error.
    let probe = options
        .connect()
        .await
        .map_err(|error| connect_error(error, server))?;
    let _ = probe.close().await;

    let pool = PgPoolOptions::new()
        .max_connections(4)
        .acquire_timeout(CONNECT_TIMEOUT)
        .connect_lazy_with(options);
    Ok(Postgres {
        pool,
        runs: sql::Runs::default(),
    })
}

#[async_trait]
impl Driver for Postgres {
    async fn server_version(&self) -> Result<String, DriverError> {
        let version: String = sqlx::query_scalar("SELECT current_setting('server_version')")
            .fetch_one(&self.pool)
            .await?;
        let number = version.split_whitespace().next().unwrap_or(&version);
        Ok(format!("PostgreSQL {number}"))
    }

    async fn schema(&self) -> Result<Vec<SchemaNode>, DriverError> {
        let schemas: Vec<SchemaRow> = sqlx::query_as(SCHEMAS).fetch_all(&self.pool).await?;
        let relations: Vec<RelationRow> = sqlx::query_as(RELATIONS).fetch_all(&self.pool).await?;
        let columns: Vec<ColumnRow> = sqlx::query_as(COLUMNS).fetch_all(&self.pool).await?;
        let functions: Vec<FunctionRow> = sqlx::query_as(FUNCTIONS).fetch_all(&self.pool).await?;
        Ok(sql::tree(Catalog {
            schemas: schemas.into_iter().map(schema).collect(),
            relations: relations.into_iter().map(relation).collect(),
            columns: columns.into_iter().map(column).collect(),
            functions: functions.into_iter().map(function).collect(),
        }))
    }

    async fn run_query(&self, run_id: &str, sql: &str) -> Result<QueryResult, DriverError> {
        query::run(&self.pool, &self.runs, run_id, sql).await
    }

    async fn run_read_only(&self, run_id: &str, sql: &str) -> Result<QueryResult, DriverError> {
        query::run_read_only(&self.pool, &self.runs, run_id, sql).await
    }

    async fn stop_query(&self, run_id: &str) -> Result<(), DriverError> {
        query::stop(&self.pool, &self.runs, run_id).await
    }

    fn unfiltered_writes(&self, text: &str) -> Vec<String> {
        sql::unfiltered_writes(text, &DIALECT)
    }

    fn sql(&self) -> Result<&(dyn SqlDriver + 'static), DriverError> {
        Ok(self)
    }

    fn keys(&self) -> Result<&(dyn KeyDriver + 'static), DriverError> {
        Err(NO_KEYS)
    }

    async fn close(&self) {
        self.pool.close().await;
    }
}

#[async_trait]
impl SqlDriver for Postgres {
    async fn foreign_keys(&self) -> Result<Vec<ForeignKey>, DriverError> {
        let rows: Vec<ForeignKeyRow> = sqlx::query_as(FOREIGN_KEYS).fetch_all(&self.pool).await?;
        Ok(rows
            .into_iter()
            .map(|row| ForeignKey {
                table: row.table_id,
                columns: row.columns,
                references: row.references_id,
                referenced_columns: row.referenced_columns,
                unique: row.is_unique,
                nullable: row.nullable,
            })
            .collect())
    }

    async fn table_details(&self) -> Result<Vec<TableDetails>, DriverError> {
        let rows: Vec<DetailRow> = sqlx::query_as(TABLE_DETAILS).fetch_all(&self.pool).await?;
        Ok(sql::table_details(rows.into_iter().map(|row| {
            sql::DetailRow {
                table: row.table_id,
                rows: row.row_estimate,
                column: ColumnDetails {
                    name: row.name,
                    nullable: row.nullable,
                    unique: row.is_unique,
                    indexed: row.indexed,
                },
            }
        })))
    }

    async fn schema_structure(&self, schema: &str) -> Result<SchemaStructure, DriverError> {
        structure::schema(&self.pool, schema).await
    }

    async fn schema_objects(&self, schema: &str) -> Result<SchemaObjects, DriverError> {
        objects::load(&self.pool, schema).await
    }

    async fn table_structure(&self, table: &str) -> Result<TableStructure, DriverError> {
        structure::table(&self.pool, table).await
    }

    async fn database_options(&self) -> Result<DatabaseOptions, DriverError> {
        structure::database_options(&self.pool).await
    }

    async fn users(&self) -> Result<UserList, DriverError> {
        access::users(&self.pool).await
    }

    async fn table_access(&self, table: &str) -> Result<AccessGrid, DriverError> {
        access::table(&self.pool, table).await
    }

    async fn user_access(&self, user: &str, schema: &str) -> Result<AccessGrid, DriverError> {
        access::user_grid(&self.pool, user, schema).await
    }

    async fn structure_sql(&self, change: &StructureChange) -> Result<String, DriverError> {
        sql::structure::change_sql(self, change).await
    }

    async fn table_page(&self, table: &str, query: &TableQuery) -> Result<TablePage, DriverError> {
        table::page(&self.pool, table, query).await
    }

    async fn count_rows(
        &self,
        run_id: &str,
        table: &str,
        filter: &str,
    ) -> Result<f64, DriverError> {
        sql::structure::count_rows(self, run_id, table, filter).await
    }

    async fn changes_sql(&self, table: &str, changes: &[RowChange]) -> Result<String, DriverError> {
        table::changes_sql(&self.pool, table, changes).await
    }

    async fn apply_changes(&self, table: &str, changes: &[RowChange]) -> Result<(), DriverError> {
        table::apply(&self.pool, table, changes).await
    }
}

pub(crate) const DIALECT: Dialect = Dialect {
    placeholder: |position| format!("${position}"),
    default_row: "DEFAULT VALUES",
    quotes: &[('\'', Escapes::AfterE), ('"', Escapes::Never)],
    dollar_quotes: true,
    hash_comments: false,
};

fn data_kind(category: &str, type_name: &str) -> DataKind {
    match (category, type_name) {
        (_, "json" | "jsonb") => DataKind::Json,
        ("N", _) => DataKind::Number,
        ("S" | "E", _) => DataKind::Text,
        ("D" | "T", _) => DataKind::Date,
        ("B", _) => DataKind::Bool,
        _ => DataKind::Other,
    }
}

fn column(row: ColumnRow) -> (String, SchemaNode) {
    let key = if row.primary_key {
        Some(ColumnKey::Primary)
    } else if row.foreign_key {
        Some(ColumnKey::Foreign)
    } else {
        None
    };
    let node = SchemaNode {
        id: format!("{}.{}", row.relation_id, row.ident),
        label: row.name,
        kind: SchemaNodeKind::Column {
            data: data_kind(&row.category, &row.type_name),
            key,
        },
        detail: Some(row.data_type),
        children: Vec::new(),
    };
    (row.relation_id, node)
}

/// What makes a relation special, from its `relkind` and whether it is a partition.
fn relation_detail(kind: &str, partition: bool) -> Option<&'static str> {
    match kind {
        "m" => Some("materialized"),
        "p" => Some("partitioned"),
        "f" => Some("foreign"),
        _ if partition => Some("partition"),
        _ => None,
    }
}

fn relation(row: RelationRow) -> (String, SchemaNode) {
    let node = SchemaNode {
        id: format!("{}.{}", row.schema_id, row.ident),
        detail: relation_detail(&row.kind, row.partition).map(str::to_owned),
        kind: if matches!(row.kind.as_str(), "v" | "m") {
            SchemaNodeKind::View
        } else {
            SchemaNodeKind::Table
        },
        label: row.name,
        children: Vec::new(),
    };
    (row.schema_id, node)
}

fn function(row: FunctionRow) -> (String, SchemaNode) {
    let node = SchemaNode {
        id: row.id,
        label: row.name,
        kind: SchemaNodeKind::Function,
        detail: row.result,
        children: Vec::new(),
    };
    (row.schema_id, node)
}

fn schema(row: SchemaRow) -> SchemaNode {
    SchemaNode {
        id: row.id,
        label: row.name,
        kind: SchemaNodeKind::Schema,
        detail: None,
        children: Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sql::filter_cases;

    fn relation_row(name: &str, kind: &str) -> RelationRow {
        RelationRow {
            schema_id: "public".to_owned(),
            ident: name.to_owned(),
            name: name.to_owned(),
            kind: kind.to_owned(),
            partition: false,
        }
    }

    fn column_row(primary_key: bool, foreign_key: bool) -> ColumnRow {
        ColumnRow {
            relation_id: "public.orders".to_owned(),
            ident: "\"Id\"".to_owned(),
            name: "Id".to_owned(),
            data_type: "bigint".to_owned(),
            category: "N".to_owned(),
            type_name: "int8".to_owned(),
            primary_key,
            foreign_key,
        }
    }

    #[test]
    fn maps_type_categories_to_data_kinds() {
        let cases = [
            ("N", "int4", DataKind::Number),
            ("S", "text", DataKind::Text),
            ("E", "order_status", DataKind::Text),
            ("D", "timestamptz", DataKind::Date),
            ("T", "interval", DataKind::Date),
            ("B", "bool", DataKind::Bool),
            ("U", "jsonb", DataKind::Json),
            ("U", "uuid", DataKind::Other),
            ("A", "_int4", DataKind::Other),
        ];

        for (category, type_name, expected) in cases {
            assert_eq!(data_kind(category, type_name), expected, "{type_name}");
        }
    }

    #[test]
    fn gives_a_column_the_id_of_its_relation_and_its_key() {
        let columns: Vec<_> = [(true, true), (false, true), (false, false)]
            .into_iter()
            .map(|(primary, foreign)| column(column_row(primary, foreign)))
            .map(|(relation, node)| (relation, node.id, node.kind))
            .collect();

        let column = |key| {
            (
                "public.orders".to_owned(),
                "public.orders.\"Id\"".to_owned(),
                SchemaNodeKind::Column {
                    data: DataKind::Number,
                    key,
                },
            )
        };
        assert_eq!(
            columns,
            [
                column(Some(ColumnKey::Primary)),
                column(Some(ColumnKey::Foreign)),
                column(None)
            ]
        );
    }

    #[test]
    fn describes_special_relations() {
        let mut partition = relation_row("metrics_2026", "r");
        partition.partition = true;
        let cases = [
            (relation_row("orders", "r"), None, SchemaNodeKind::Table),
            (
                relation_row("monthly_sales", "m"),
                Some("materialized"),
                SchemaNodeKind::View,
            ),
            (
                relation_row("metrics", "p"),
                Some("partitioned"),
                SchemaNodeKind::Table,
            ),
            (partition, Some("partition"), SchemaNodeKind::Table),
        ];

        for (row, detail, kind) in cases {
            let name = row.name.clone();
            let (_, node) = relation(row);
            assert_eq!(
                (node.detail.as_deref(), node.kind),
                (detail, kind),
                "{name}"
            );
        }
    }

    #[test]
    fn checks_a_filter_with_postgresql_strings() {
        filter_cases::accepts(
            &DIALECT,
            &[
                "\"Weird; (Name\" IS NOT NULL",
                "note = E'it\\'s (fine'",
                "body = $$a ; ) -- b$$",
                "body = $tag$a $$ ; b$tag$ AND id = 1",
                "amount$ > 1",
            ],
        );
        filter_cases::refuses(
            &DIALECT,
            &[
                ("\"open = 1", filter_cases::QUOTE),
                ("body = $$open", filter_cases::QUOTE),
                ("name = 'it\\'s; x'", filter_cases::SEMICOLON),
            ],
        );
    }
}
