use std::collections::HashMap;

use async_trait::async_trait;
use dbrew_core::{
    ColumnKey, ConnectionConfig, ConnectionSecrets, DataKind, Endpoint, ForeignKey, QueryResult,
    RowChange, SchemaNode, SchemaNodeKind, ServerEndpoint, TablePage, TableQuery,
};
use sqlx::postgres::{PgConnectOptions, PgPoolOptions, PgSslMode};
use sqlx::{ConnectOptions, Connection, PgPool};

use crate::{CONNECT_TIMEOUT, Driver, DriverError};

mod condition;
mod query;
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

// A partition repeats the keys of its parent: those copies are left out.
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
                  ORDER BY key.position) AS referenced_columns \
     FROM pg_constraint k \
     JOIN pg_class c ON c.oid = k.conrelid \
     JOIN pg_namespace n ON n.oid = c.relnamespace \
     JOIN pg_class rc ON rc.oid = k.confrelid \
     JOIN pg_namespace rn ON rn.oid = rc.relnamespace \
     WHERE k.contype = 'f' AND k.conparentid = 0 AND ",
    user_schemas!(),
    " ORDER BY table_id, k.conname"
);

#[derive(sqlx::FromRow)]
struct ForeignKeyRow {
    table_id: String,
    references_id: String,
    columns: Vec<String>,
    referenced_columns: Vec<String>,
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
    runs: query::Runs,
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
        runs: query::Runs::default(),
    })
}

fn connect_error(error: sqlx::Error, server: &ServerEndpoint) -> DriverError {
    match error {
        sqlx::Error::Io(source) => DriverError::Unreachable {
            address: format!("{}:{}", server.host, server.port),
            reason: source.to_string(),
        },
        other => other.into(),
    }
}

impl From<sqlx::Error> for DriverError {
    fn from(error: sqlx::Error) -> Self {
        match error {
            sqlx::Error::Database(error) => DriverError::Database(error.message().to_owned()),
            other => DriverError::Database(other.to_string()),
        }
    }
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
        let schemas = sqlx::query_as(SCHEMAS).fetch_all(&self.pool).await?;
        let relations = sqlx::query_as(RELATIONS).fetch_all(&self.pool).await?;
        let columns = sqlx::query_as(COLUMNS).fetch_all(&self.pool).await?;
        let functions = sqlx::query_as(FUNCTIONS).fetch_all(&self.pool).await?;
        Ok(tree(schemas, relations, columns, functions))
    }

    async fn foreign_keys(&self) -> Result<Vec<ForeignKey>, DriverError> {
        let rows: Vec<ForeignKeyRow> = sqlx::query_as(FOREIGN_KEYS).fetch_all(&self.pool).await?;
        Ok(rows
            .into_iter()
            .map(|row| ForeignKey {
                table: row.table_id,
                columns: row.columns,
                references: row.references_id,
                referenced_columns: row.referenced_columns,
            })
            .collect())
    }

    async fn table_page(&self, table: &str, query: &TableQuery) -> Result<TablePage, DriverError> {
        table::page(&self.pool, table, query).await
    }

    async fn apply_changes(&self, table: &str, changes: &[RowChange]) -> Result<(), DriverError> {
        table::apply(&self.pool, table, changes).await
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

    async fn close(&self) {
        self.pool.close().await;
    }
}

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

fn column(row: ColumnRow) -> SchemaNode {
    let key = if row.primary_key {
        Some(ColumnKey::Primary)
    } else if row.foreign_key {
        Some(ColumnKey::Foreign)
    } else {
        None
    };
    SchemaNode {
        id: format!("{}.{}", row.relation_id, row.ident),
        label: row.name,
        kind: SchemaNodeKind::Column {
            data: data_kind(&row.category, &row.type_name),
            key,
        },
        detail: Some(row.data_type),
        children: Vec::new(),
    }
}

fn relation_detail(row: &RelationRow) -> Option<&'static str> {
    match row.kind.as_str() {
        "m" => Some("materialized"),
        "p" => Some("partitioned"),
        "f" => Some("foreign"),
        _ if row.partition => Some("partition"),
        _ => None,
    }
}

fn folder(
    schema_id: &str,
    slug: &str,
    label: &str,
    children: Vec<SchemaNode>,
) -> Option<SchemaNode> {
    if children.is_empty() {
        return None;
    }
    Some(SchemaNode {
        id: format!("{schema_id}/{slug}"),
        label: label.to_owned(),
        kind: SchemaNodeKind::Folder,
        detail: None,
        children,
    })
}

/// Schemas hold their tables, then a Views and a Functions folder when there is something in them.
fn tree(
    schemas: Vec<SchemaRow>,
    relations: Vec<RelationRow>,
    columns: Vec<ColumnRow>,
    functions: Vec<FunctionRow>,
) -> Vec<SchemaNode> {
    let mut columns_of: HashMap<String, Vec<SchemaNode>> = HashMap::new();
    for row in columns {
        columns_of
            .entry(row.relation_id.clone())
            .or_default()
            .push(column(row));
    }

    let mut tables_of: HashMap<String, Vec<SchemaNode>> = HashMap::new();
    let mut views_of: HashMap<String, Vec<SchemaNode>> = HashMap::new();
    for row in relations {
        let id = format!("{}.{}", row.schema_id, row.ident);
        let view = matches!(row.kind.as_str(), "v" | "m");
        let node = SchemaNode {
            children: columns_of.remove(&id).unwrap_or_default(),
            id,
            detail: relation_detail(&row).map(str::to_owned),
            label: row.name,
            kind: if view {
                SchemaNodeKind::View
            } else {
                SchemaNodeKind::Table
            },
        };
        let group = if view { &mut views_of } else { &mut tables_of };
        group.entry(row.schema_id).or_default().push(node);
    }

    let mut functions_of: HashMap<String, Vec<SchemaNode>> = HashMap::new();
    for row in functions {
        functions_of
            .entry(row.schema_id)
            .or_default()
            .push(SchemaNode {
                id: row.id,
                label: row.name,
                kind: SchemaNodeKind::Function,
                detail: row.result,
                children: Vec::new(),
            });
    }

    schemas
        .into_iter()
        .map(|schema| {
            let mut children = tables_of.remove(&schema.id).unwrap_or_default();
            let views = views_of.remove(&schema.id).unwrap_or_default();
            let functions = functions_of.remove(&schema.id).unwrap_or_default();
            children.extend(folder(&schema.id, "views", "Views", views));
            children.extend(folder(&schema.id, "functions", "Functions", functions));
            SchemaNode {
                id: schema.id,
                label: schema.name,
                kind: SchemaNodeKind::Schema,
                detail: None,
                children,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn relation(schema: &str, name: &str, kind: &str) -> RelationRow {
        RelationRow {
            schema_id: schema.to_owned(),
            ident: name.to_owned(),
            name: name.to_owned(),
            kind: kind.to_owned(),
            partition: false,
        }
    }

    fn column_row(relation: &str, name: &str, primary_key: bool, foreign_key: bool) -> ColumnRow {
        ColumnRow {
            relation_id: relation.to_owned(),
            ident: name.to_owned(),
            name: name.to_owned(),
            data_type: "bigint".to_owned(),
            category: "N".to_owned(),
            type_name: "int8".to_owned(),
            primary_key,
            foreign_key,
        }
    }

    fn schema(name: &str) -> SchemaRow {
        SchemaRow {
            id: name.to_owned(),
            name: name.to_owned(),
        }
    }

    fn labels(nodes: &[SchemaNode]) -> Vec<&str> {
        nodes.iter().map(|node| node.label.as_str()).collect()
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
    fn puts_tables_first_then_the_views_and_functions_folders() {
        let nodes = tree(
            vec![schema("public")],
            vec![
                relation("public", "orders", "r"),
                relation("public", "revenue", "v"),
            ],
            Vec::new(),
            vec![FunctionRow {
                schema_id: "public".to_owned(),
                id: "public.total(uuid)".to_owned(),
                name: "total".to_owned(),
                result: Some("numeric".to_owned()),
            }],
        );

        assert_eq!(labels(&nodes[0].children), ["orders", "Views", "Functions"]);
    }

    #[test]
    fn leaves_out_the_folders_of_a_schema_without_views_or_functions() {
        let nodes = tree(
            vec![schema("public"), schema("empty")],
            vec![relation("public", "orders", "r")],
            Vec::new(),
            Vec::new(),
        );

        assert_eq!(
            (labels(&nodes[0].children), nodes[1].children.len()),
            (vec!["orders"], 0)
        );
    }

    #[test]
    fn gives_each_relation_its_own_columns() {
        let nodes = tree(
            vec![schema("public"), schema("inventory")],
            vec![
                relation("public", "products", "r"),
                relation("inventory", "products", "r"),
            ],
            vec![
                column_row("public.products", "id", true, false),
                column_row("inventory.products", "sku", false, false),
            ],
            Vec::new(),
        );

        let columns: Vec<_> = nodes
            .iter()
            .map(|schema| schema.children[0].children[0].id.as_str())
            .collect();
        assert_eq!(columns, ["public.products.id", "inventory.products.sku"]);
    }

    #[test]
    fn marks_primary_and_foreign_key_columns() {
        let keys: Vec<_> = [(true, true), (false, true), (false, false)]
            .into_iter()
            .map(|(primary, foreign)| column(column_row("t", "c", primary, foreign)).kind)
            .collect();

        let kind = |key| SchemaNodeKind::Column {
            data: DataKind::Number,
            key,
        };
        assert_eq!(
            keys,
            [
                kind(Some(ColumnKey::Primary)),
                kind(Some(ColumnKey::Foreign)),
                kind(None)
            ]
        );
    }

    #[test]
    fn describes_special_relations() {
        let mut partition = relation("public", "metrics_2026", "r");
        partition.partition = true;
        let cases = [
            (relation("public", "orders", "r"), None),
            (
                relation("public", "monthly_sales", "m"),
                Some("materialized"),
            ),
            (relation("public", "metrics", "p"), Some("partitioned")),
            (partition, Some("partition")),
        ];

        for (row, expected) in cases {
            assert_eq!(relation_detail(&row), expected, "{}", row.name);
        }
    }
}
