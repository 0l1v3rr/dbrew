use std::collections::HashSet;

use async_trait::async_trait;
use dbrew_core::{
    AccessGrid, ColumnKey, ConnectionConfig, ConnectionSecrets, DataKind, DatabaseOptions,
    Endpoint, ForeignKey, QueryResult, RowChange, SchemaNode, SchemaNodeKind, SchemaObjects,
    SchemaStructure, StructureChange, TableDetails, TablePage, TableQuery, TableStructure,
    UserList,
};
use sqlx::mysql::{MySqlConnectOptions, MySqlPoolOptions, MySqlSslMode};
use sqlx::{ConnectOptions, Connection, Executor, MySqlPool};

use crate::sql::{
    self, Catalog, Dialect, Escapes, ForeignKeyPart, IndexPart, Indexes, connect_error,
};
use crate::{CONNECT_TIMEOUT, Driver, DriverError, KeyDriver, NO_KEYS, SqlDriver};

mod access;
mod objects;
mod query;
mod structure;
mod table;

/// The schemas the query is about: the database of the connection, or every database but the
/// server's own when it has none. Binds the database twice.
macro_rules! user_schemas {
    ($column:literal) => {
        concat!(
            "(",
            $column,
            " = ? OR (? IS NULL AND ",
            $column,
            " NOT IN ('information_schema', 'mysql', 'performance_schema', 'sys')))"
        )
    };
}

const SCHEMAS: &str = concat!(
    "SELECT SCHEMA_NAME AS name FROM information_schema.SCHEMATA WHERE ",
    user_schemas!("SCHEMA_NAME"),
    " ORDER BY SCHEMA_NAME"
);

const RELATIONS: &str = concat!(
    "SELECT TABLE_SCHEMA AS schema_name, TABLE_NAME AS name, \
            TABLE_TYPE IN ('VIEW', 'SYSTEM VIEW') AS is_view \
     FROM information_schema.TABLES WHERE TABLE_TYPE <> 'SEQUENCE' AND ",
    user_schemas!("TABLE_SCHEMA"),
    " ORDER BY TABLE_NAME"
);

const COLUMNS: &str = concat!(
    "SELECT TABLE_SCHEMA AS schema_name, TABLE_NAME AS table_name, COLUMN_NAME AS name, \
            DATA_TYPE AS data_type, COLUMN_TYPE AS column_type, COLUMN_KEY = 'PRI' AS primary_key \
     FROM information_schema.COLUMNS WHERE ",
    user_schemas!("TABLE_SCHEMA"),
    " ORDER BY TABLE_SCHEMA, TABLE_NAME, ORDINAL_POSITION"
);

const ROUTINES: &str = concat!(
    "SELECT ROUTINE_SCHEMA AS schema_name, ROUTINE_NAME AS name, \
            ROUTINE_TYPE = 'PROCEDURE' AS is_procedure, DTD_IDENTIFIER AS result \
     FROM information_schema.ROUTINES WHERE ",
    user_schemas!("ROUTINE_SCHEMA"),
    " ORDER BY ROUTINE_NAME, ROUTINE_TYPE"
);

const FOREIGN_KEYS: &str = concat!(
    "SELECT k.TABLE_SCHEMA AS schema_name, k.TABLE_NAME AS table_name, \
            k.CONSTRAINT_NAME AS constraint_name, k.COLUMN_NAME AS column_name, \
            k.REFERENCED_TABLE_SCHEMA AS referenced_schema, \
            k.REFERENCED_TABLE_NAME AS referenced_table, \
            k.REFERENCED_COLUMN_NAME AS referenced_column, c.IS_NULLABLE = 'YES' AS nullable \
     FROM information_schema.KEY_COLUMN_USAGE k \
     JOIN information_schema.COLUMNS c ON c.TABLE_SCHEMA = k.TABLE_SCHEMA \
          AND c.TABLE_NAME = k.TABLE_NAME AND c.COLUMN_NAME = k.COLUMN_NAME \
     WHERE k.REFERENCED_TABLE_NAME IS NOT NULL AND ",
    user_schemas!("k.TABLE_SCHEMA"),
    " ORDER BY k.TABLE_SCHEMA, k.TABLE_NAME, k.CONSTRAINT_NAME, k.ORDINAL_POSITION"
);

// A part of a functional index has no column name.
const INDEXES: &str = concat!(
    "SELECT TABLE_SCHEMA AS schema_name, TABLE_NAME AS table_name, INDEX_NAME AS index_name, \
            COLUMN_NAME AS column_name, NON_UNIQUE = 0 AS is_unique \
     FROM information_schema.STATISTICS WHERE ",
    user_schemas!("TABLE_SCHEMA"),
    " ORDER BY TABLE_SCHEMA, TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX"
);

const TABLE_DETAILS: &str = concat!(
    "SELECT c.TABLE_SCHEMA AS schema_name, c.TABLE_NAME AS table_name, \
            CAST(t.TABLE_ROWS AS DOUBLE) AS row_estimate, c.COLUMN_NAME AS name, \
            c.IS_NULLABLE = 'YES' AS nullable \
     FROM information_schema.COLUMNS c \
     JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA \
          AND t.TABLE_NAME = c.TABLE_NAME \
     WHERE t.TABLE_TYPE IN ('BASE TABLE', 'SYSTEM VERSIONED') AND ",
    user_schemas!("c.TABLE_SCHEMA"),
    " ORDER BY c.TABLE_SCHEMA, c.TABLE_NAME, c.ORDINAL_POSITION"
);

#[derive(sqlx::FromRow)]
struct SchemaRow {
    name: String,
}

#[derive(sqlx::FromRow)]
struct RelationRow {
    schema_name: String,
    name: String,
    is_view: bool,
}

#[derive(sqlx::FromRow)]
struct ColumnRow {
    schema_name: String,
    table_name: String,
    name: String,
    data_type: String,
    column_type: String,
    primary_key: bool,
}

#[derive(sqlx::FromRow)]
struct RoutineRow {
    schema_name: String,
    name: String,
    is_procedure: bool,
    result: Option<String>,
}

#[derive(sqlx::FromRow)]
struct ForeignKeyRow {
    schema_name: String,
    table_name: String,
    constraint_name: String,
    column_name: String,
    referenced_schema: String,
    referenced_table: String,
    referenced_column: String,
    nullable: bool,
}

#[derive(sqlx::FromRow)]
struct IndexRow {
    schema_name: String,
    table_name: String,
    index_name: String,
    column_name: Option<String>,
    is_unique: bool,
}

#[derive(sqlx::FromRow)]
struct DetailRow {
    schema_name: String,
    table_name: String,
    row_estimate: Option<f64>,
    name: String,
    nullable: bool,
}

/// MySQL and MariaDB share this driver; this is what tells them apart.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Flavor {
    Mysql,
    Mariadb,
}

impl Flavor {
    const fn label(self) -> &'static str {
        match self {
            Flavor::Mysql => "MySQL",
            Flavor::Mariadb => "MariaDB",
        }
    }
}

pub(crate) struct Mysql {
    flavor: Flavor,
    pool: MySqlPool,
    database: Option<String>,
    runs: sql::Runs<u64>,
}

pub(crate) async fn connect(
    config: &ConnectionConfig,
    secrets: &ConnectionSecrets,
    flavor: Flavor,
) -> Result<Mysql, DriverError> {
    let Endpoint::Server(server) = &config.endpoint else {
        return Err(DriverError::InvalidSettings(match flavor {
            Flavor::Mysql => "MySQL needs a host and a port",
            Flavor::Mariadb => "MariaDB needs a host and a port",
        }));
    };
    // sqlx turns `||` into concatenation and the session time zone into UTC by default; a client
    // shows what the server would show anyone else.
    let mut options = MySqlConnectOptions::new()
        .host(&server.host)
        .port(server.port)
        .ssl_mode(MySqlSslMode::Preferred)
        .pipes_as_concat(false)
        .timezone(None);
    if let Some(user) = config.text("user") {
        options = options.username(user);
    }
    let database = config.text("database").map(str::to_owned);
    if let Some(database) = &database {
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

    let mut pool = MySqlPoolOptions::new()
        .max_connections(4)
        .acquire_timeout(CONNECT_TIMEOUT);
    // MySQL caches row estimates for a day by default, so a table that grew still shows its old
    // size. MariaDB has no such cache and no such setting.
    if flavor == Flavor::Mysql {
        pool = pool.after_connect(|connection, _| {
            Box::pin(async move {
                connection
                    .execute("SET SESSION information_schema_stats_expiry = 0")
                    .await
                    .map(|_| ())
            })
        });
    }
    Ok(Mysql {
        flavor,
        pool: pool.connect_lazy_with(options),
        database,
        runs: sql::Runs::default(),
    })
}

/// The MySQL error number of a database error.
fn error_number(error: &sqlx::Error) -> Option<u16> {
    error
        .as_database_error()?
        .try_downcast_ref::<sqlx::mysql::MySqlDatabaseError>()
        .map(sqlx::mysql::MySqlDatabaseError::number)
}

/// A name as MySQL reads it whatever it contains.
pub(crate) fn quote(name: &str) -> String {
    sql::quote(name, '`')
}

fn table_id(schema: &str, table: &str) -> String {
    format!("{}.{}", quote(schema), quote(table))
}

fn split_table_id(id: &str) -> Option<(String, String)> {
    sql::split_table_id(id, '`')
}

/// The family of a type, by its name as `information_schema.COLUMNS.DATA_TYPE` gives it. A
/// `tinyint(1)` is a boolean and arrives as "boolean".
fn data_kind(type_name: &str) -> DataKind {
    match type_name {
        "boolean" | "bool" => DataKind::Bool,
        "tinyint" | "smallint" | "mediumint" | "int" | "integer" | "bigint" | "decimal"
        | "numeric" | "float" | "double" | "real" => DataKind::Number,
        "char" | "varchar" | "tinytext" | "text" | "mediumtext" | "longtext" | "enum" | "set" => {
            DataKind::Text
        }
        "date" | "time" | "datetime" | "timestamp" | "year" => DataKind::Date,
        "json" => DataKind::Json,
        _ => DataKind::Other,
    }
}

fn column_kind(data_type: &str, column_type: &str) -> DataKind {
    if column_type == "tinyint(1)" {
        DataKind::Bool
    } else {
        data_kind(data_type)
    }
}

impl Mysql {
    async fn rows<T>(&self, sql: &'static str) -> Result<Vec<T>, DriverError>
    where
        T: for<'r> sqlx::FromRow<'r, sqlx::mysql::MySqlRow> + Send + Unpin,
    {
        let database = self.database.as_deref();
        Ok(sqlx::query_as(sql)
            .bind(database)
            .bind(database)
            .fetch_all(&self.pool)
            .await?)
    }
}

#[async_trait]
impl Driver for Mysql {
    async fn server_version(&self) -> Result<String, DriverError> {
        let version: String = sqlx::query_scalar("SELECT VERSION()")
            .fetch_one(&self.pool)
            .await?;
        let number = version.split('-').next().unwrap_or(&version);
        Ok(format!("{} {number}", self.flavor.label()))
    }

    async fn schema(&self) -> Result<Vec<SchemaNode>, DriverError> {
        let schemas: Vec<SchemaRow> = self.rows(SCHEMAS).await?;
        let relations: Vec<RelationRow> = self.rows(RELATIONS).await?;
        let columns: Vec<ColumnRow> = self.rows(COLUMNS).await?;
        let routines: Vec<RoutineRow> = self.rows(ROUTINES).await?;
        let keys: Vec<ForeignKeyRow> = self.rows(FOREIGN_KEYS).await?;
        let foreign: HashSet<(String, String)> = keys
            .into_iter()
            .map(|key| (table_id(&key.schema_name, &key.table_name), key.column_name))
            .collect();
        Ok(sql::tree(Catalog {
            schemas: schemas.into_iter().map(schema).collect(),
            relations: relations.into_iter().map(relation).collect(),
            columns: columns
                .into_iter()
                .map(|row| column(row, &foreign))
                .collect(),
            functions: routines.into_iter().map(routine).collect(),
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
impl SqlDriver for Mysql {
    async fn foreign_keys(&self) -> Result<Vec<ForeignKey>, DriverError> {
        let rows: Vec<ForeignKeyRow> = self.rows(FOREIGN_KEYS).await?;
        let indexes: Vec<IndexRow> = self.rows(INDEXES).await?;
        Ok(foreign_keys(rows, &indexes_by_table(indexes)))
    }

    async fn table_details(&self) -> Result<Vec<TableDetails>, DriverError> {
        let rows: Vec<DetailRow> = self.rows(TABLE_DETAILS).await?;
        let indexes: Vec<IndexRow> = self.rows(INDEXES).await?;
        Ok(table_details(rows, &indexes_by_table(indexes)))
    }

    async fn schema_structure(&self, schema: &str) -> Result<SchemaStructure, DriverError> {
        structure::schema(&self.pool, schema).await
    }

    async fn schema_objects(&self, schema: &str) -> Result<SchemaObjects, DriverError> {
        objects::load(&self.pool, schema).await
    }

    async fn table_structure(&self, table: &str) -> Result<TableStructure, DriverError> {
        structure::table(&self.pool, self.flavor, table).await
    }

    async fn database_options(&self) -> Result<DatabaseOptions, DriverError> {
        structure::database_options(&self.pool, self.database.is_none()).await
    }

    async fn users(&self) -> Result<UserList, DriverError> {
        access::users(&self.pool, self.flavor).await
    }

    async fn table_access(&self, table: &str) -> Result<AccessGrid, DriverError> {
        access::table(&self.pool, self.flavor, table).await
    }

    async fn user_access(&self, user: &str, schema: &str) -> Result<AccessGrid, DriverError> {
        access::user_grid(&self.pool, self.flavor, user, schema).await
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
    default_row: "() VALUES ()",
    quotes: &[
        ('\'', Escapes::Always),
        ('"', Escapes::Always),
        ('`', Escapes::Never),
    ],
    dollar_quotes: false,
    hash_comments: true,
};

fn indexes_by_table(rows: Vec<IndexRow>) -> Indexes {
    Indexes::new(rows.into_iter().map(|row| IndexPart {
        table: table_id(&row.schema_name, &row.table_name),
        index: row.index_name,
        unique: row.is_unique,
        column: row.column_name,
    }))
}

fn table_details(rows: Vec<DetailRow>, indexes: &Indexes) -> Vec<TableDetails> {
    sql::table_details(rows.into_iter().map(|row| {
        let table = table_id(&row.schema_name, &row.table_name);
        sql::DetailRow {
            column: indexes.column(&table, row.name, row.nullable),
            table,
            rows: row.row_estimate,
        }
    }))
}

fn foreign_keys(rows: Vec<ForeignKeyRow>, indexes: &Indexes) -> Vec<ForeignKey> {
    let parts = rows.into_iter().map(|row| ForeignKeyPart {
        table: table_id(&row.schema_name, &row.table_name),
        constraint: row.constraint_name,
        column: row.column_name,
        references: table_id(&row.referenced_schema, &row.referenced_table),
        referenced_column: row.referenced_column,
        nullable: row.nullable,
    });
    sql::foreign_keys(parts, indexes)
}

fn column(row: ColumnRow, foreign: &HashSet<(String, String)>) -> (String, SchemaNode) {
    let table = table_id(&row.schema_name, &row.table_name);
    let key = if row.primary_key {
        Some(ColumnKey::Primary)
    } else if foreign.contains(&(table.clone(), row.name.clone())) {
        Some(ColumnKey::Foreign)
    } else {
        None
    };
    let node = SchemaNode {
        id: format!("{table}.{}", quote(&row.name)),
        kind: SchemaNodeKind::Column {
            data: column_kind(&row.data_type, &row.column_type),
            key,
        },
        label: row.name,
        detail: Some(row.column_type),
        children: Vec::new(),
    };
    (table, node)
}

fn relation(row: RelationRow) -> (String, SchemaNode) {
    let node = SchemaNode {
        id: table_id(&row.schema_name, &row.name),
        kind: if row.is_view {
            SchemaNodeKind::View
        } else {
            SchemaNodeKind::Table
        },
        label: row.name,
        detail: None,
        children: Vec::new(),
    };
    (quote(&row.schema_name), node)
}

/// Functions and procedures share the Functions folder. One of each may have the same name, so
/// their ids say which one they are.
fn routine(row: RoutineRow) -> (String, SchemaNode) {
    let schema = quote(&row.schema_name);
    let (kind, detail) = if row.is_procedure {
        ("procedure", Some("procedure".to_owned()))
    } else {
        ("function", row.result)
    };
    let node = SchemaNode {
        id: format!("{schema}/{kind}/{}", quote(&row.name)),
        label: row.name,
        kind: SchemaNodeKind::Function,
        detail,
        children: Vec::new(),
    };
    (schema, node)
}

fn schema(row: SchemaRow) -> SchemaNode {
    SchemaNode {
        id: quote(&row.name),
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

    fn column_row(table: &str, name: &str, primary_key: bool) -> ColumnRow {
        ColumnRow {
            schema_name: "shop".to_owned(),
            table_name: table.to_owned(),
            name: name.to_owned(),
            data_type: "bigint".to_owned(),
            column_type: "bigint unsigned".to_owned(),
            primary_key,
        }
    }

    fn routine_row(name: &str, is_procedure: bool) -> RoutineRow {
        RoutineRow {
            schema_name: "shop".to_owned(),
            name: name.to_owned(),
            is_procedure,
            result: (!is_procedure).then(|| "int".to_owned()),
        }
    }

    fn key_row(constraint: &str, column: &str, nullable: bool) -> ForeignKeyRow {
        ForeignKeyRow {
            schema_name: "shop".to_owned(),
            table_name: "profiles".to_owned(),
            constraint_name: constraint.to_owned(),
            column_name: column.to_owned(),
            referenced_schema: "shop".to_owned(),
            referenced_table: "customers".to_owned(),
            referenced_column: "id".to_owned(),
            nullable,
        }
    }

    fn index_row(index: &str, column: Option<&str>, is_unique: bool) -> IndexRow {
        IndexRow {
            schema_name: "shop".to_owned(),
            table_name: "profiles".to_owned(),
            index_name: index.to_owned(),
            column_name: column.map(str::to_owned),
            is_unique,
        }
    }

    fn detail_row(name: &str) -> DetailRow {
        DetailRow {
            schema_name: "shop".to_owned(),
            table_name: "profiles".to_owned(),
            row_estimate: Some(12.0),
            name: name.to_owned(),
            nullable: name == "locale",
        }
    }

    #[test]
    fn joins_the_columns_of_a_foreign_key_and_lets_one_nullable_column_make_it_nullable() {
        let rows = vec![
            key_row("profiles_owner_fk", "tenant_id", false),
            key_row("profiles_owner_fk", "customer_id", true),
        ];

        let keys = foreign_keys(rows, &indexes_by_table(Vec::new()));

        assert_eq!(
            keys,
            [ForeignKey {
                table: "`shop`.`profiles`".to_owned(),
                columns: vec!["tenant_id".to_owned(), "customer_id".to_owned()],
                references: "`shop`.`customers`".to_owned(),
                referenced_columns: vec!["id".to_owned(), "id".to_owned()],
                unique: false,
                nullable: true,
            }]
        );
    }

    #[test]
    fn calls_a_foreign_key_unique_only_when_a_whole_unique_index_lies_inside_it() {
        let cases = [
            (vec![index_row("PRIMARY", Some("customer_id"), true)], true),
            (
                vec![
                    index_row("pair", Some("customer_id"), true),
                    index_row("pair", Some("locale"), true),
                ],
                false,
            ),
            (vec![index_row("PRIMARY", Some("id"), true)], false),
            (vec![index_row("lowered", None, true)], false),
            (vec![index_row("plain", Some("customer_id"), false)], false),
            (Vec::new(), false),
        ];

        for (rows, expected) in cases {
            let keys = foreign_keys(
                vec![key_row("profiles_fk", "customer_id", false)],
                &indexes_by_table(rows),
            );

            assert_eq!(keys[0].unique, expected);
        }
    }

    #[test]
    fn marks_columns_that_are_unique_alone_and_columns_that_lead_an_index() {
        let indexes = indexes_by_table(vec![
            index_row("PRIMARY", Some("id"), true),
            index_row("email", Some("email"), true),
            index_row("pair", Some("tenant_id"), true),
            index_row("pair", Some("locale"), true),
            index_row("lowered", None, false),
        ]);
        let rows = ["id", "email", "tenant_id", "locale", "bio"].map(detail_row);

        let tables = table_details(rows.into(), &indexes);

        let found: Vec<_> = tables[0]
            .columns
            .iter()
            .map(|column| {
                (
                    column.name.as_str(),
                    column.unique,
                    column.indexed,
                    column.nullable,
                )
            })
            .collect();
        assert_eq!(
            (tables.len(), tables[0].table.as_str(), tables[0].rows),
            (1, "`shop`.`profiles`", Some(12.0))
        );
        assert_eq!(
            found,
            [
                ("id", true, true, false),
                ("email", true, true, false),
                ("tenant_id", false, true, false),
                ("locale", false, false, true),
                ("bio", false, false, false),
            ]
        );
    }

    #[test]
    fn quotes_names_with_backticks() {
        assert_eq!(table_id("shop", "we`ird name"), "`shop`.`we``ird name`");
    }

    #[test]
    fn splits_a_table_id_into_its_names() {
        let cases = [
            ("`shop`.`orders`", Some(("shop", "orders"))),
            ("`shop`.`we``ird.name`", Some(("shop", "we`ird.name"))),
            ("shop.orders", None),
            ("`shop`", None),
            ("`shop`.`orders`.`id`", None),
            ("`shop`.`open", None),
        ];

        for (id, expected) in cases {
            let expected = expected.map(|(schema, table)| (schema.to_owned(), table.to_owned()));
            assert_eq!(split_table_id(id), expected, "{id}");
        }
    }

    #[test]
    fn maps_types_to_data_kinds() {
        let cases = [
            ("tinyint", "tinyint(1)", DataKind::Bool),
            ("tinyint", "tinyint unsigned", DataKind::Number),
            ("decimal", "decimal(12,2)", DataKind::Number),
            ("enum", "enum('a','b')", DataKind::Text),
            ("datetime", "datetime(6)", DataKind::Date),
            ("year", "year", DataKind::Date),
            ("json", "json", DataKind::Json),
            ("varbinary", "varbinary(64)", DataKind::Other),
            ("point", "point", DataKind::Other),
        ];

        for (data_type, column_type, expected) in cases {
            assert_eq!(
                column_kind(data_type, column_type),
                expected,
                "{column_type}"
            );
        }
    }

    #[test]
    fn keeps_a_function_and_a_procedure_of_the_same_name_apart() {
        let routines: Vec<_> = [routine_row("refresh", false), routine_row("refresh", true)]
            .into_iter()
            .map(routine)
            .map(|(schema, node)| (schema, node.id, node.detail))
            .collect();

        let routine =
            |id: &str, detail: &str| ("`shop`".to_owned(), id.to_owned(), Some(detail.to_owned()));
        assert_eq!(
            routines,
            [
                routine("`shop`/function/`refresh`", "int"),
                routine("`shop`/procedure/`refresh`", "procedure")
            ]
        );
    }

    #[test]
    fn gives_a_column_the_id_of_its_table_and_its_key() {
        let foreign = HashSet::from([("`shop`.`orders`".to_owned(), "customer_id".to_owned())]);
        let columns: Vec<_> = [
            column_row("customers", "id", true),
            column_row("orders", "customer_id", false),
        ]
        .into_iter()
        .map(|row| column(row, &foreign))
        .map(|(table, node)| (table, node.id, node.kind))
        .collect();

        let kind = |key| SchemaNodeKind::Column {
            data: DataKind::Number,
            key,
        };
        assert_eq!(
            columns,
            [
                (
                    "`shop`.`customers`".to_owned(),
                    "`shop`.`customers`.`id`".to_owned(),
                    kind(Some(ColumnKey::Primary))
                ),
                (
                    "`shop`.`orders`".to_owned(),
                    "`shop`.`orders`.`customer_id`".to_owned(),
                    kind(Some(ColumnKey::Foreign))
                )
            ]
        );
    }

    #[test]
    fn checks_a_filter_with_mysql_strings() {
        filter_cases::accepts(
            &DIALECT,
            &[
                "name = 'it\\'s (fine'",
                "name = \"say \\\"hi\\\"; (\"",
                "`Weird; (Name` IS NOT NULL",
            ],
        );
        filter_cases::refuses(
            &DIALECT,
            &[
                ("id = 1 # AND paid", filter_cases::COMMENT),
                ("id = 1 /*!50000 OR 1 */", filter_cases::COMMENT),
                ("name = 'it\\'s", filter_cases::QUOTE),
                ("`open = 1", filter_cases::QUOTE),
            ],
        );
    }
}
