use std::collections::HashSet;
use std::sync::Arc;
use std::sync::atomic::AtomicBool;

use async_trait::async_trait;
use dbrew_core::{
    AccessGrid, ColumnKey, ConnectionConfig, DataKind, DatabaseOptions, Endpoint, ForeignKey,
    QueryResult, RowChange, SchemaNode, SchemaNodeKind, SchemaObjects, SchemaStructure,
    StructureChange, TableDetails, TablePage, TableQuery, TableStructure, UserList,
};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions, SqliteRow, SqliteValueRef};
use sqlx::{ConnectOptions, Connection, Decode, Row, SqlitePool, TypeInfo, ValueRef};

use crate::sql::access::NO_USERS;
use crate::sql::{self, Catalog, Dialect, Escapes, ForeignKeyPart, IndexPart, Indexes};
use crate::{CONNECT_TIMEOUT, Driver, DriverError, KeyDriver, NO_KEYS, SqlDriver, tunnel};

/// The database of the file. Attached databases belong to the run that attached them.
const SCHEMA: &str = "main";

/// The tables and views of the file, as `t` from `pragma_table_list`: not SQLite's own tables
/// (`sqlite_sequence`) or the shadow tables behind a virtual table.
macro_rules! user_relations {
    () => {
        "t.schema = 'main' AND t.type IN ('table', 'view', 'virtual') \
         AND t.name NOT LIKE 'sqlite\\_%' ESCAPE '\\'"
    };
}

/// Whether the column `c` of the table `t` is the rowid: an `INTEGER PRIMARY KEY`, which SQLite
/// fills when a row gets none.
macro_rules! rowid_alias {
    () => {
        "(t.wr = 0 AND c.pk = 1 AND upper(c.type) = 'INTEGER' \
          AND (SELECT count(*) FROM pragma_table_info(t.name, t.schema) k WHERE k.pk > 0) = 1)"
    };
}

/// Whether the column `c` of the table `t` takes NULL. A primary key column of an ordinary table
/// does, unless it is the rowid.
macro_rules! nullable {
    () => {
        concat!(
            "(c.\"notnull\" = 0 AND NOT (c.pk > 0 AND (t.wr = 1 OR ",
            rowid_alias!(),
            ")))"
        )
    };
}

// After the macros, which the modules use too.
mod objects;
mod query;
mod structure;
mod table;

const RELATIONS: &str = concat!(
    "SELECT t.name AS name, t.type = 'view' AS is_view FROM pragma_table_list t WHERE ",
    user_relations!(),
    " ORDER BY t.name"
);

// The hidden columns of a virtual table are left out; generated columns are hidden too, but not
// left out.
const COLUMNS: &str = concat!(
    "SELECT t.name AS table_name, t.type = 'view' AS is_view, c.name AS name, \
            c.type AS data_type, c.pk AS key_position, ",
    nullable!(),
    " AS nullable \
     FROM pragma_table_list t JOIN pragma_table_xinfo(t.name, t.schema) c \
     WHERE c.hidden <> 1 AND ",
    user_relations!(),
    " ORDER BY t.name, c.cid"
);

// A key without referenced columns points to the primary key of the other table.
const FOREIGN_KEYS: &str = concat!(
    "SELECT t.name AS table_name, f.id AS key_id, f.\"from\" AS column_name, \
            f.\"table\" AS referenced_table, \
            coalesce(f.\"to\", (SELECT p.name FROM pragma_table_info(f.\"table\", t.schema) p \
                                WHERE p.pk = f.seq + 1), '') AS referenced_column, ",
    nullable!(),
    " AS nullable \
     FROM pragma_table_list t \
     JOIN pragma_foreign_key_list(t.name, t.schema) f \
     JOIN pragma_table_info(t.name, t.schema) c ON c.name = f.\"from\" \
     WHERE t.type = 'table' AND ",
    user_relations!(),
    " ORDER BY t.name, f.id, f.seq"
);

// Partial indexes are left out: they find only some rows. The rowid has no index of its own
// and is added as one.
const INDEXES: &str = concat!(
    "SELECT t.name AS table_name, i.name AS index_name, i.\"unique\" AS is_unique, \
            ii.name AS column_name, ii.seqno AS position \
     FROM pragma_table_list t \
     JOIN pragma_index_list(t.name, t.schema) i \
     JOIN pragma_index_info(i.name, t.schema) ii \
     WHERE t.type = 'table' AND i.partial = 0 AND ",
    user_relations!(),
    " UNION ALL \
     SELECT t.name, '', TRUE, c.name, 0 \
     FROM pragma_table_list t JOIN pragma_table_info(t.name, t.schema) c \
     WHERE t.type = 'table' AND ",
    rowid_alias!(),
    " AND ",
    user_relations!(),
    " ORDER BY table_name, index_name, position"
);

#[derive(sqlx::FromRow)]
struct RelationRow {
    name: String,
    is_view: bool,
}

#[derive(sqlx::FromRow)]
struct ColumnRow {
    table_name: String,
    is_view: bool,
    name: String,
    data_type: String,
    key_position: i64,
    nullable: bool,
}

#[derive(sqlx::FromRow)]
struct ForeignKeyRow {
    table_name: String,
    key_id: i64,
    column_name: String,
    referenced_table: String,
    referenced_column: String,
    nullable: bool,
}

#[derive(sqlx::FromRow)]
struct IndexRow {
    table_name: String,
    index_name: String,
    is_unique: bool,
    column_name: Option<String>,
}

pub(crate) struct Sqlite {
    pool: SqlitePool,
    options: SqliteConnectOptions,
    runs: sql::Runs<Arc<AtomicBool>>,
}

/// Opens the file, which must exist: a typo in the path must not create an empty database.
/// Foreign keys are enforced (sqlx's default), so an edit cannot break them.
pub(crate) async fn connect(config: &ConnectionConfig) -> Result<Sqlite, DriverError> {
    let Endpoint::File(file) = &config.endpoint else {
        return Err(DriverError::InvalidSettings("SQLite needs a file"));
    };
    let path = tunnel::expand_home(&file.path);
    if !path.is_file() {
        return Err(DriverError::MissingFile(file.path.clone()));
    }
    let options = SqliteConnectOptions::new().filename(path);

    // Opening does not read the file: a query tells whether it is a database at all.
    let mut probe = options.connect().await?;
    let checked = sqlx::query("SELECT count(*) FROM sqlite_schema")
        .execute(&mut probe)
        .await;
    let _ = probe.close().await;
    checked?;

    let pool = SqlitePoolOptions::new()
        .max_connections(4)
        .acquire_timeout(CONNECT_TIMEOUT)
        .connect_lazy_with(options.clone());
    Ok(Sqlite {
        pool,
        options,
        runs: sql::Runs::default(),
    })
}

/// A name as SQLite reads it whatever it contains.
pub(crate) fn quote(name: &str) -> String {
    sql::quote(name, '"')
}

fn table_id(table: &str) -> String {
    format!("{}.{}", quote(SCHEMA), quote(table))
}

/// The name of a table of the file from the id of its node.
fn table_name(id: &str) -> Option<String> {
    sql::split_table_id(id, '"')
        .filter(|(schema, _)| schema == SCHEMA)
        .map(|(_, table)| table)
}

/// The family of a declared type, by SQLite's own rules for its affinity, after the names that
/// say more than the affinity: booleans, dates and JSON. A type SQLite does not know is shown as
/// it is.
fn data_kind(declared: &str) -> DataKind {
    let name = declared.to_ascii_lowercase();
    let name = name.split('(').next().unwrap_or_default().trim();
    match name {
        "boolean" | "bool" => DataKind::Bool,
        "date" | "datetime" | "timestamp" | "time" => DataKind::Date,
        "json" | "jsonb" => DataKind::Json,
        "numeric" | "decimal" => DataKind::Number,
        _ if name.contains("int") => DataKind::Number,
        _ if name.contains("char") || name.contains("clob") || name.contains("text") => {
            DataKind::Text
        }
        _ if name.contains("real") || name.contains("floa") || name.contains("doub") => {
            DataKind::Number
        }
        _ => DataKind::Other,
    }
}

/// Every SQLite value carries its own storage class, whatever the column declares.
enum Storage {
    Integer,
    Real,
    Text,
    Blob,
}

/// A real number in the shortest form that reads back as the same number. SQLite's own text
/// form keeps only 15 digits.
fn real(number: f64) -> String {
    if number.is_infinite() {
        if number > 0.0 { "Inf" } else { "-Inf" }.to_owned()
    } else {
        format!("{number:?}")
    }
}

/// A value as text: numbers and text as they are, binary data and text that is not UTF-8 as
/// hex.
fn text(value: SqliteValueRef<'_>) -> Result<Option<String>, DriverError> {
    if value.is_null() {
        return Ok(None);
    }
    let storage = match value.type_info().name() {
        "INTEGER" => Storage::Integer,
        "REAL" => Storage::Real,
        "BLOB" => Storage::Blob,
        _ => Storage::Text,
    };
    let decoded = match storage {
        Storage::Integer => <i64 as Decode<sqlx::Sqlite>>::decode(value).map(|n| n.to_string()),
        Storage::Real => <f64 as Decode<sqlx::Sqlite>>::decode(value).map(real),
        Storage::Blob => <&[u8] as Decode<sqlx::Sqlite>>::decode(value).map(sql::hex),
        Storage::Text => <&[u8] as Decode<sqlx::Sqlite>>::decode(value).map(|bytes| {
            std::str::from_utf8(bytes).map_or_else(|_| sql::hex(bytes), str::to_owned)
        }),
    };
    decoded
        .map(Some)
        .map_err(|error| DriverError::Database(error.to_string()))
}

fn texts(row: &SqliteRow) -> Result<Vec<Option<String>>, DriverError> {
    (0..row.len())
        .map(|index| text(row.try_get_raw(index)?))
        .collect()
}

impl Sqlite {
    async fn rows<T>(&self, sql: &'static str) -> Result<Vec<T>, DriverError>
    where
        T: for<'r> sqlx::FromRow<'r, SqliteRow> + Send + Unpin,
    {
        Ok(sqlx::query_as(sql).fetch_all(&self.pool).await?)
    }

    async fn indexes(&self) -> Result<Indexes, DriverError> {
        let rows: Vec<IndexRow> = self.rows(INDEXES).await?;
        Ok(Indexes::new(rows.into_iter().map(|row| IndexPart {
            table: table_id(&row.table_name),
            index: row.index_name,
            unique: row.is_unique,
            column: row.column_name,
        })))
    }
}

#[async_trait]
impl Driver for Sqlite {
    async fn server_version(&self) -> Result<String, DriverError> {
        let version: String = sqlx::query_scalar("SELECT sqlite_version()")
            .fetch_one(&self.pool)
            .await?;
        Ok(format!("SQLite {version}"))
    }

    async fn schema(&self) -> Result<Vec<SchemaNode>, DriverError> {
        let relations: Vec<RelationRow> = self.rows(RELATIONS).await?;
        let columns: Vec<ColumnRow> = self.rows(COLUMNS).await?;
        let keys: Vec<ForeignKeyRow> = self.rows(FOREIGN_KEYS).await?;
        let foreign: HashSet<(String, String)> = keys
            .into_iter()
            .map(|key| (key.table_name, key.column_name))
            .collect();
        Ok(sql::tree(Catalog {
            schemas: vec![SchemaNode {
                id: quote(SCHEMA),
                label: SCHEMA.to_owned(),
                kind: SchemaNodeKind::Schema,
                detail: None,
                children: Vec::new(),
            }],
            relations: relations.into_iter().map(relation).collect(),
            columns: columns
                .into_iter()
                .map(|row| column(row, &foreign))
                .collect(),
            functions: Vec::new(),
        }))
    }

    async fn run_query(&self, run_id: &str, sql: &str) -> Result<QueryResult, DriverError> {
        query::run(&self.pool, &self.runs, run_id, sql).await
    }

    async fn run_read_only(&self, run_id: &str, sql: &str) -> Result<QueryResult, DriverError> {
        query::run_read_only(&self.options, &self.runs, run_id, sql).await
    }

    async fn stop_query(&self, run_id: &str) -> Result<(), DriverError> {
        query::stop(&self.runs, run_id).await;
        Ok(())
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
impl SqlDriver for Sqlite {
    async fn foreign_keys(&self) -> Result<Vec<ForeignKey>, DriverError> {
        let rows: Vec<ForeignKeyRow> = self.rows(FOREIGN_KEYS).await?;
        let parts = rows.into_iter().map(|row| ForeignKeyPart {
            table: table_id(&row.table_name),
            constraint: row.key_id.to_string(),
            column: row.column_name,
            references: table_id(&row.referenced_table),
            referenced_column: row.referenced_column,
            nullable: row.nullable,
        });
        Ok(sql::foreign_keys(parts, &self.indexes().await?))
    }

    /// SQLite keeps no row count: counting is a scan of the whole table.
    async fn table_details(&self) -> Result<Vec<TableDetails>, DriverError> {
        let rows: Vec<ColumnRow> = self.rows(COLUMNS).await?;
        let indexes = self.indexes().await?;
        Ok(sql::table_details(
            rows.into_iter().filter(|row| !row.is_view).map(|row| {
                let table = table_id(&row.table_name);
                sql::DetailRow {
                    column: indexes.column(&table, row.name, row.nullable),
                    table,
                    rows: None,
                }
            }),
        ))
    }

    async fn schema_structure(&self, schema: &str) -> Result<SchemaStructure, DriverError> {
        structure::schema(&self.pool, self.options.get_filename(), schema).await
    }

    async fn schema_objects(&self, schema: &str) -> Result<SchemaObjects, DriverError> {
        objects::load(&self.pool, schema).await
    }

    async fn table_structure(&self, table: &str) -> Result<TableStructure, DriverError> {
        structure::table(&self.pool, table).await
    }

    async fn database_options(&self) -> Result<DatabaseOptions, DriverError> {
        Err(structure::NO_SERVER)
    }

    async fn users(&self) -> Result<UserList, DriverError> {
        Err(NO_USERS)
    }

    async fn table_access(&self, _table: &str) -> Result<AccessGrid, DriverError> {
        Err(NO_USERS)
    }

    async fn user_access(&self, _user: &str, _schema: &str) -> Result<AccessGrid, DriverError> {
        Err(NO_USERS)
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
    placeholder: |_| "?".to_owned(),
    default_row: "DEFAULT VALUES",
    quotes: &[
        ('\'', Escapes::Never),
        ('"', Escapes::Never),
        ('`', Escapes::Never),
    ],
    dollar_quotes: false,
    hash_comments: false,
};

fn relation(row: RelationRow) -> (String, SchemaNode) {
    let node = SchemaNode {
        id: table_id(&row.name),
        kind: if row.is_view {
            SchemaNodeKind::View
        } else {
            SchemaNodeKind::Table
        },
        label: row.name,
        detail: None,
        children: Vec::new(),
    };
    (quote(SCHEMA), node)
}

fn column(row: ColumnRow, foreign: &HashSet<(String, String)>) -> (String, SchemaNode) {
    let table = table_id(&row.table_name);
    let key = if row.key_position > 0 {
        Some(ColumnKey::Primary)
    } else if foreign.contains(&(row.table_name, row.name.clone())) {
        Some(ColumnKey::Foreign)
    } else {
        None
    };
    let node = SchemaNode {
        id: format!("{table}.{}", quote(&row.name)),
        kind: SchemaNodeKind::Column {
            data: data_kind(&row.data_type),
            key,
        },
        label: row.name,
        detail: (!row.data_type.is_empty()).then_some(row.data_type),
        children: Vec::new(),
    };
    (table, node)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sql::filter_cases;

    #[test]
    fn maps_declared_types_to_data_kinds() {
        let cases = [
            ("INTEGER", DataKind::Number),
            ("UNSIGNED BIG INT", DataKind::Number),
            ("DECIMAL(10, 2)", DataKind::Number),
            ("double precision", DataKind::Number),
            ("VARCHAR(50)", DataKind::Text),
            ("CLOB", DataKind::Text),
            ("BOOLEAN", DataKind::Bool),
            ("DATETIME", DataKind::Date),
            ("JSON", DataKind::Json),
            ("BLOB", DataKind::Other),
            ("UUID", DataKind::Other),
            ("", DataKind::Other),
        ];

        for (declared, expected) in cases {
            assert_eq!(data_kind(declared), expected, "{declared}");
        }
    }

    #[test]
    fn writes_real_numbers_so_they_read_back_the_same() {
        let numbers = [0.1, 0.300_000_000_000_000_04, 100.0, 1e308, f64::INFINITY];

        let texts = numbers.map(real);

        assert_eq!(
            texts,
            ["0.1", "0.30000000000000004", "100.0", "1e308", "Inf"]
        );
    }

    #[test]
    fn finds_only_tables_of_the_main_database_by_their_id() {
        let cases = [
            ("\"main\".\"orders\"", Some("orders")),
            ("\"main\".\"we\"\"ird.name\"", Some("we\"ird.name")),
            ("\"temp\".\"orders\"", None),
            ("main.orders", None),
        ];

        for (id, expected) in cases {
            assert_eq!(table_name(id).as_deref(), expected, "{id}");
        }
    }

    #[test]
    fn checks_a_filter_with_sqlite_strings() {
        filter_cases::accepts(
            &DIALECT,
            &[
                "name = 'it''s (fine'",
                "\"Weird; (Name\" IS NOT NULL",
                "`back; tick` = 1",
                "path = 'C:\\'",
            ],
        );
        filter_cases::refuses(
            &DIALECT,
            &[
                ("\"open = 1", filter_cases::QUOTE),
                ("`open = 1", filter_cases::QUOTE),
            ],
        );
    }
}
