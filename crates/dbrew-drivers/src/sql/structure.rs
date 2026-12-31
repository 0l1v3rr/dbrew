//! What the engines share of the Structure tab: the SQL of a change, and how the catalog rows of
//! indexes and foreign keys, one per column, become one item each.

use async_trait::async_trait;
use dbrew_core::{
    AccessChange, ColumnInput, ColumnStructure, DatabaseEncoding, ForeignKeyInput,
    ForeignKeyStructure, IndexKind, IndexStructure, ReferentialAction, StructureChange,
    StructureSupport,
};

use super::{Dialect, check_filter, quote};
use crate::{DriverError, SqlDriver};

/// A relation a change names, as its engine found it in the catalog. The quoted names are built
/// from the catalog and never from what the caller sent.
pub(crate) struct Target {
    pub ident: String,
    /// The quoted name of its schema.
    pub schema: String,
    pub name: String,
    pub comment: Option<String>,
    /// What `DROP` calls it: `TABLE`, `VIEW`.
    pub noun: &'static str,
    pub is_table: bool,
}

/// Where an engine takes the comment of a table or column.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Comments {
    Never,
    /// In the definition: `COMMENT 'text'`.
    Inline,
    /// In a statement of its own: `COMMENT ON`.
    Statement,
}

/// How an engine writes the changes.
pub(crate) struct Ddl {
    pub dialect: &'static Dialect,
    pub quote: char,
    /// What deletes every row of a table.
    pub truncate: &'static str,
    /// One `DROP` takes several relations, so tables that point to each other go together.
    pub drops_several: bool,
    pub truncates_several: bool,
    /// One `ALTER TABLE` drops several columns.
    pub alters_several: bool,
    pub cascade: bool,
    pub restart_identity: bool,
    pub comments: Comments,
    /// What makes the database number the rows of a column.
    pub auto_increment: Option<&'static str>,
    /// Writes `NULL` for a column that takes it: MySQL makes some types `NOT NULL` otherwise.
    pub writes_null: bool,
    /// A table is renamed to a name with its schema.
    pub renames_with_schema: bool,
    /// A string takes backslash escapes.
    pub backslashes: bool,
    /// What `ALTER TABLE` calls a foreign key to drop it; none where it cannot change the keys
    /// and columns of a table.
    pub drop_foreign_key: Option<&'static str>,
    pub types: &'static [&'static str],
}

const NOTHING_PICKED: DriverError = DriverError::InvalidChange("nothing was picked to change");
const NO_NAME: DriverError = DriverError::InvalidChange("give it a name");
const NO_COLUMNS: DriverError = DriverError::InvalidChange("pick at least one column");
pub(crate) const UNSUPPORTED: DriverError =
    DriverError::InvalidChange("this database cannot change that on an existing table");

/// What an engine adds to the shared code to write a change: its catalog, and the changes whose
/// SQL has little in common.
#[async_trait]
pub(crate) trait Structures: Sync {
    fn ddl(&self) -> &'static Ddl;
    /// `name` is quoted, the encoding and the collation are not.
    async fn create_database(
        &self,
        name: &str,
        encoding: Option<&str>,
        collation: Option<&str>,
    ) -> Result<String, DriverError>;
    /// The SQL of a change to the users or their permissions.
    async fn access_sql(&self, change: &AccessChange) -> Result<String, DriverError>;
    /// The quoted name of the schema with this node id.
    async fn schema_ident(&self, id: &str) -> Result<String, DriverError>;
    async fn target(&self, id: &str) -> Result<Target, DriverError>;
    async fn columns(&self, target: &Target) -> Result<Vec<ColumnStructure>, DriverError>;
    /// `to` differs from `current`, and only in its name when the column is generated.
    async fn edit_column(
        &self,
        target: &Target,
        current: &ColumnStructure,
        to: &ColumnInput,
    ) -> Result<String, DriverError>;
    /// An index that is not the primary key. The names are quoted.
    fn add_index(&self, target: &Target, name: &str, unique: bool, columns: &str) -> String;
    async fn drop_index(
        &self,
        target: &Target,
        name: &str,
        cascade: bool,
    ) -> Result<String, DriverError>;
}

/// The encodings with their collations, from rows that are sorted by encoding.
pub(crate) fn encodings(rows: impl IntoIterator<Item = (String, String)>) -> Vec<DatabaseEncoding> {
    let mut encodings: Vec<DatabaseEncoding> = Vec::new();
    for (name, collation) in rows {
        match encodings.last_mut() {
            Some(last) if last.name == name => last.collations.push(collation),
            _ => encodings.push(DatabaseEncoding {
                name,
                collations: vec![collation],
            }),
        }
    }
    encodings
}

/// Counts the rows of a table or view that meet the filter, which can take as long as reading all
/// of them. It is a run like any other, so `stop_query` stops it.
pub(crate) async fn count_rows(
    engine: &(impl Structures + SqlDriver),
    run_id: &str,
    table: &str,
    filter: &str,
) -> Result<f64, DriverError> {
    check_filter(filter, engine.ddl().dialect)?;
    let mut sql = format!("SELECT count(*) FROM {}", engine.target(table).await?.ident);
    if !filter.trim().is_empty() {
        sql.push_str(&format!(" WHERE ({filter})"));
    }
    let result = engine.run_read_only(run_id, &sql).await?;
    result
        .rows
        .first()
        .and_then(|row| row.first()?.as_deref()?.parse().ok())
        .ok_or_else(|| DriverError::Database("the database returned no count".to_owned()))
}

/// The SQL of a change. It runs nothing.
pub(crate) async fn change_sql(
    engine: &impl Structures,
    change: &StructureChange,
) -> Result<String, DriverError> {
    let ddl = engine.ddl();
    match change {
        StructureChange::CreateDatabase {
            name,
            encoding,
            collation,
        } => {
            engine
                .create_database(&ddl.name(name)?, encoding.as_deref(), collation.as_deref())
                .await
        }
        StructureChange::Access { change } => engine.access_sql(change).await,
        StructureChange::CreateTable {
            schema,
            name,
            comment,
            columns,
            primary_key,
        } => ddl.create_table(
            &engine.schema_ident(schema).await?,
            name,
            comment.as_deref(),
            columns,
            primary_key,
        ),
        StructureChange::EditTable {
            table,
            name,
            comment,
        } => ddl.edit_table(
            &table_target(engine, table).await?,
            name,
            comment.as_deref(),
        ),
        StructureChange::Drop { relations, cascade } => {
            ddl.drop(&targets(engine, relations).await?, *cascade)
        }
        StructureChange::Truncate {
            tables,
            cascade,
            restart_identity,
        } => ddl.truncate(&targets(engine, tables).await?, *cascade, *restart_identity),
        StructureChange::AddColumn { table, column } => {
            ddl.add_column(&table_target(engine, table).await?, column)
        }
        StructureChange::EditColumn { table, column, to } => {
            edit_column(engine, &table_target(engine, table).await?, column, to).await
        }
        StructureChange::DropColumns {
            table,
            columns,
            cascade,
        } => ddl.drop_columns(&table_target(engine, table).await?, columns, *cascade),
        StructureChange::AddIndex { table, index } => {
            let target = table_target(engine, table).await?;
            let columns = ddl.names(&index.columns)?;
            if index.kind == IndexKind::Primary {
                ddl.drop_foreign_key.ok_or(UNSUPPORTED)?;
                return Ok(format!(
                    "ALTER TABLE {} ADD PRIMARY KEY ({columns});",
                    target.ident
                ));
            }
            let unique = index.kind == IndexKind::Unique;
            Ok(engine.add_index(&target, &ddl.name(&index.name)?, unique, &columns))
        }
        StructureChange::DropIndex {
            table,
            index,
            cascade,
        } => {
            let target = table_target(engine, table).await?;
            engine.drop_index(&target, index, *cascade).await
        }
        StructureChange::AddForeignKey { table, key } => {
            let target = table_target(engine, table).await?;
            let references = table_target(engine, &key.references).await?;
            ddl.add_foreign_key(&target, &references, key)
        }
        StructureChange::DropForeignKey { table, name } => {
            let target = table_target(engine, table).await?;
            let drop = ddl.drop_foreign_key.ok_or(UNSUPPORTED)?;
            Ok(format!(
                "ALTER TABLE {} {drop} {};",
                target.ident,
                ddl.name(name)?
            ))
        }
        StructureChange::AddCheck {
            table,
            name,
            condition,
        } => ddl.add_check(
            &table_target(engine, table).await?,
            name.as_deref(),
            condition,
        ),
        StructureChange::DropCheck { table, name } => {
            let target = table_target(engine, table).await?;
            ddl.drop_foreign_key.ok_or(UNSUPPORTED)?;
            Ok(format!(
                "ALTER TABLE {} DROP CONSTRAINT {};",
                target.ident,
                ddl.name(name)?
            ))
        }
    }
}

async fn targets(engine: &impl Structures, ids: &[String]) -> Result<Vec<Target>, DriverError> {
    let mut found = Vec::with_capacity(ids.len());
    for id in ids {
        found.push(engine.target(id).await?);
    }
    Ok(found)
}

async fn table_target(engine: &impl Structures, id: &str) -> Result<Target, DriverError> {
    let target = engine.target(id).await?;
    if target.is_table {
        Ok(target)
    } else {
        Err(DriverError::InvalidChange("only a table can be changed"))
    }
}

async fn edit_column(
    engine: &impl Structures,
    target: &Target,
    name: &str,
    to: &ColumnInput,
) -> Result<String, DriverError> {
    let ddl = engine.ddl();
    ddl.name(&to.name)?;
    let columns = engine.columns(target).await?;
    let current = columns
        .iter()
        .find(|column| column.name == name)
        .ok_or_else(|| DriverError::UnknownColumn(name.to_owned()))?;
    let redefined = redefines(current, to);
    if !redefined && current.name == to.name {
        return Err(DriverError::InvalidChange("nothing was changed"));
    }
    if redefined {
        if current.generated {
            return Err(DriverError::InvalidChange(
                "only the name of a generated column can change",
            ));
        }
        ddl.check_expressions(to)?;
    }
    engine.edit_column(target, current, to).await
}

/// Whether more than the name of the column changes.
pub(crate) fn redefines(current: &ColumnStructure, to: &ColumnInput) -> bool {
    current.data_type != to.data_type
        || current.nullable != to.nullable
        || current.default != to.default
        || current.comment != to.comment
}

impl Ddl {
    pub(crate) fn support(&self) -> StructureSupport {
        StructureSupport {
            cascade: self.cascade,
            restart_identity: self.restart_identity,
            comments: self.comments != Comments::Never,
            auto_increment: self.auto_increment.is_some(),
            alter: self.drop_foreign_key.is_some(),
            types: self.types.iter().map(|&name| name.to_owned()).collect(),
        }
    }

    /// A name the user typed, quoted.
    pub(crate) fn name(&self, name: &str) -> Result<String, DriverError> {
        if name.trim().is_empty() {
            Err(NO_NAME)
        } else {
            Ok(quote(name, self.quote))
        }
    }

    fn names(&self, names: &[String]) -> Result<String, DriverError> {
        if names.is_empty() {
            return Err(NO_COLUMNS);
        }
        let quoted: Vec<String> = names
            .iter()
            .map(|name| self.name(name))
            .collect::<Result<_, _>>()?;
        Ok(quoted.join(", "))
    }

    pub(crate) fn literal(&self, text: &str) -> String {
        let text = if self.backslashes {
            text.replace('\\', "\\\\")
        } else {
            text.to_owned()
        };
        quote(&text, '\'')
    }

    /// A type and a default are SQL, so what does not stay inside its place is refused.
    fn check_expressions(&self, column: &ColumnInput) -> Result<(), DriverError> {
        if column.data_type.trim().is_empty() {
            return Err(DriverError::InvalidChange("a column needs a type"));
        }
        for sql in [Some(&column.data_type), column.default.as_ref()]
            .into_iter()
            .flatten()
        {
            self.check_expression(sql)?;
        }
        Ok(())
    }

    fn check_expression(&self, sql: &str) -> Result<(), DriverError> {
        check_filter(sql, self.dialect).map_err(|_| {
            DriverError::InvalidChange(
                "this takes one expression: no semicolon, no comment, and every quote and parenthesis closed",
            )
        })
    }

    fn add_check(
        &self,
        target: &Target,
        name: Option<&str>,
        condition: &str,
    ) -> Result<String, DriverError> {
        self.drop_foreign_key.ok_or(UNSUPPORTED)?;
        if condition.trim().is_empty() {
            return Err(DriverError::InvalidChange("a check needs a condition"));
        }
        self.check_expression(condition)?;
        let named = match name {
            Some(name) => format!("CONSTRAINT {} ", self.name(name)?),
            None => String::new(),
        };
        Ok(format!(
            "ALTER TABLE {} ADD {named}CHECK ({condition});",
            target.ident
        ))
    }

    /// The type of a column and what follows it. `kept` is what the engine adds to keep.
    pub(crate) fn definition(&self, column: &ColumnInput, kept: &str) -> String {
        let mut sql = column.data_type.clone();
        if !column.nullable {
            sql.push_str(" NOT NULL");
        } else if self.writes_null {
            sql.push_str(" NULL");
        }
        if let Some(default) = &column.default {
            sql.push_str(" DEFAULT ");
            sql.push_str(default);
        }
        if let Some(auto_increment) = self.auto_increment.filter(|_| column.auto_increment) {
            sql.push(' ');
            sql.push_str(auto_increment);
        }
        if let Some(comment) = &column.comment
            && self.comments == Comments::Inline
        {
            sql.push_str(" COMMENT ");
            sql.push_str(&self.literal(comment));
        }
        // MariaDB takes a check only at the end.
        sql.push_str(kept);
        sql
    }

    /// The statement for a comment, where it is one of its own.
    pub(crate) fn comment_on(
        &self,
        noun: &str,
        ident: &str,
        comment: Option<&str>,
    ) -> Option<String> {
        (self.comments == Comments::Statement).then(|| {
            let text = comment.map_or_else(|| "NULL".to_owned(), |text| self.literal(text));
            format!("COMMENT ON {noun} {ident} IS {text};")
        })
    }

    fn create_table(
        &self,
        schema: &str,
        name: &str,
        comment: Option<&str>,
        columns: &[ColumnInput],
        primary_key: &[String],
    ) -> Result<String, DriverError> {
        let table = format!("{schema}.{}", self.name(name)?);
        if columns.is_empty() {
            return Err(DriverError::InvalidChange(
                "a table needs at least one column",
            ));
        }
        let mut lines = Vec::with_capacity(columns.len() + 1);
        for column in columns {
            self.check_expressions(column)?;
            lines.push(format!(
                "  {} {}",
                self.name(&column.name)?,
                self.definition(column, "")
            ));
        }
        if !primary_key.is_empty() {
            lines.push(format!("  PRIMARY KEY ({})", self.names(primary_key)?));
        }
        let options = match comment {
            Some(comment) if self.comments == Comments::Inline => {
                format!(" COMMENT = {}", self.literal(comment))
            }
            _ => String::new(),
        };
        let mut statements = vec![format!(
            "CREATE TABLE {table} (\n{}\n){options};",
            lines.join(",\n")
        )];
        if comment.is_some() {
            statements.extend(self.comment_on("TABLE", &table, comment));
        }
        for column in columns.iter().filter(|column| column.comment.is_some()) {
            let ident = format!("{table}.{}", self.name(&column.name)?);
            statements.extend(self.comment_on("COLUMN", &ident, column.comment.as_deref()));
        }
        Ok(statements.join("\n"))
    }

    fn edit_table(
        &self,
        target: &Target,
        name: &str,
        comment: Option<&str>,
    ) -> Result<String, DriverError> {
        let table = &target.ident;
        let quoted = self.name(name)?;
        let mut statements = Vec::new();
        if target.comment.as_deref() != comment {
            match self.comments {
                Comments::Never => {}
                Comments::Inline => statements.push(format!(
                    "ALTER TABLE {table} COMMENT = {};",
                    self.literal(comment.unwrap_or_default())
                )),
                Comments::Statement => {
                    statements.extend(self.comment_on("TABLE", table, comment));
                }
            }
        }
        if target.name != name {
            let to = if self.renames_with_schema {
                format!("{}.{quoted}", target.schema)
            } else {
                quoted
            };
            statements.push(format!("ALTER TABLE {table} RENAME TO {to};"));
        }
        if statements.is_empty() {
            return Err(DriverError::InvalidChange("nothing was changed"));
        }
        Ok(statements.join("\n"))
    }

    fn add_column(&self, target: &Target, column: &ColumnInput) -> Result<String, DriverError> {
        self.check_expressions(column)?;
        let table = &target.ident;
        let name = self.name(&column.name)?;
        let mut sql = format!(
            "ALTER TABLE {table} ADD COLUMN {name} {};",
            self.definition(column, "")
        );
        if column.comment.is_some()
            && let Some(comment) = self.comment_on(
                "COLUMN",
                &format!("{table}.{name}"),
                column.comment.as_deref(),
            )
        {
            sql.push('\n');
            sql.push_str(&comment);
        }
        Ok(sql)
    }

    fn add_foreign_key(
        &self,
        target: &Target,
        references: &Target,
        key: &ForeignKeyInput,
    ) -> Result<String, DriverError> {
        self.drop_foreign_key.ok_or(UNSUPPORTED)?;
        if key.columns.len() != key.referenced_columns.len() {
            return Err(DriverError::InvalidChange(
                "every column of a foreign key points to one column of the other table",
            ));
        }
        let mut sql = format!("ALTER TABLE {} ADD ", target.ident);
        if let Some(name) = &key.name {
            sql.push_str(&format!("CONSTRAINT {} ", self.name(name)?));
        }
        sql.push_str(&format!(
            "FOREIGN KEY ({}) REFERENCES {} ({})",
            self.names(&key.columns)?,
            references.ident,
            self.names(&key.referenced_columns)?
        ));
        for (event, action) in [("UPDATE", key.on_update), ("DELETE", key.on_delete)] {
            if action != ReferentialAction::NoAction {
                sql.push_str(&format!(" ON {event} {}", action.as_sql()));
            }
        }
        sql.push(';');
        Ok(sql)
    }

    pub(crate) fn suffix(&self, cascade: bool) -> &'static str {
        if cascade && self.cascade {
            " CASCADE"
        } else {
            ""
        }
    }

    fn drop(&self, targets: &[Target], cascade: bool) -> Result<String, DriverError> {
        if targets.is_empty() {
            return Err(NOTHING_PICKED);
        }
        let mut nouns: Vec<&str> = Vec::new();
        for target in targets {
            if !nouns.contains(&target.noun) {
                nouns.push(target.noun);
            }
        }
        let statements: Vec<String> = nouns
            .into_iter()
            .flat_map(|noun| {
                let idents: Vec<&str> = targets
                    .iter()
                    .filter(|target| target.noun == noun)
                    .map(|target| target.ident.as_str())
                    .collect();
                statements(
                    &format!("DROP {noun}"),
                    &idents,
                    self.drops_several,
                    self.suffix(cascade),
                )
            })
            .collect();
        Ok(statements.join("\n"))
    }

    fn truncate(
        &self,
        targets: &[Target],
        cascade: bool,
        restart_identity: bool,
    ) -> Result<String, DriverError> {
        if targets.is_empty() {
            return Err(NOTHING_PICKED);
        }
        if targets.iter().any(|target| !target.is_table) {
            return Err(DriverError::InvalidChange("only a table can be truncated"));
        }
        let idents: Vec<&str> = targets.iter().map(|target| target.ident.as_str()).collect();
        let restart = if restart_identity && self.restart_identity {
            " RESTART IDENTITY"
        } else {
            ""
        };
        Ok(statements(
            self.truncate,
            &idents,
            self.truncates_several,
            &format!("{restart}{}", self.suffix(cascade)),
        )
        .join("\n"))
    }

    fn drop_columns(
        &self,
        target: &Target,
        columns: &[String],
        cascade: bool,
    ) -> Result<String, DriverError> {
        if columns.is_empty() {
            return Err(NOTHING_PICKED);
        }
        let table = &target.ident;
        let drops: Vec<String> = columns
            .iter()
            .map(|column| {
                format!(
                    "DROP COLUMN {}{}",
                    quote(column, self.quote),
                    self.suffix(cascade)
                )
            })
            .collect();
        Ok(if self.alters_several {
            format!("ALTER TABLE {table} {};", drops.join(", "))
        } else {
            let statements: Vec<String> = drops
                .iter()
                .map(|drop| format!("ALTER TABLE {table} {drop};"))
                .collect();
            statements.join("\n")
        })
    }
}

fn statements(verb: &str, idents: &[&str], several: bool, suffix: &str) -> Vec<String> {
    if several {
        vec![format!("{verb} {}{suffix};", idents.join(", "))]
    } else {
        idents
            .iter()
            .map(|ident| format!("{verb} {ident}{suffix};"))
            .collect()
    }
}

/// One column of an index.
pub(crate) struct IndexColumn {
    pub name: String,
    pub unique: bool,
    pub primary: bool,
    pub method: Option<String>,
    pub can_drop: bool,
    pub column: String,
}

/// The columns of an index follow each other, in order.
pub(crate) fn indexes(columns: impl IntoIterator<Item = IndexColumn>) -> Vec<IndexStructure> {
    let mut indexes: Vec<IndexStructure> = Vec::new();
    for part in columns {
        match indexes.last_mut() {
            Some(index) if index.name == part.name => index.columns.push(part.column),
            _ => indexes.push(IndexStructure {
                name: part.name,
                columns: vec![part.column],
                unique: part.unique,
                primary: part.primary,
                method: part.method,
                can_drop: part.can_drop,
            }),
        }
    }
    indexes
}

/// One column of a foreign key. `key` tells the keys of a table apart, also where they have no
/// name.
pub(crate) struct KeyColumn {
    pub key: String,
    pub name: Option<String>,
    pub column: String,
    pub references: String,
    pub referenced_column: String,
    pub on_update: String,
    pub on_delete: String,
}

/// The columns of a key follow each other, in order.
pub(crate) fn foreign_keys(
    columns: impl IntoIterator<Item = KeyColumn>,
) -> Vec<ForeignKeyStructure> {
    let mut keys: Vec<(String, ForeignKeyStructure)> = Vec::new();
    for part in columns {
        match keys.last_mut() {
            Some((key, found)) if *key == part.key => {
                found.columns.push(part.column);
                found.referenced_columns.push(part.referenced_column);
            }
            _ => keys.push((
                part.key,
                ForeignKeyStructure {
                    name: part.name,
                    columns: vec![part.column],
                    references: part.references,
                    referenced_columns: vec![part.referenced_column],
                    on_update: part.on_update,
                    on_delete: part.on_delete,
                },
            )),
        }
    }
    keys.into_iter().map(|(_, key)| key).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sql::Escapes;

    const DIALECT: Dialect = Dialect {
        placeholder: |_| "?".to_owned(),
        default_row: "",
        quotes: &[('\'', Escapes::Never), ('"', Escapes::Never)],
        dollar_quotes: false,
        hash_comments: false,
    };

    /// Takes everything, with comments in statements of their own.
    const LISTS: Ddl = Ddl {
        dialect: &DIALECT,
        quote: '"',
        truncate: "TRUNCATE TABLE",
        drops_several: true,
        truncates_several: true,
        alters_several: true,
        cascade: true,
        restart_identity: true,
        comments: Comments::Statement,
        auto_increment: Some("IDENTITY"),
        writes_null: false,
        renames_with_schema: false,
        backslashes: false,
        drop_foreign_key: Some("DROP CONSTRAINT"),
        types: &["bigint"],
    };

    const INLINE: Ddl = Ddl {
        comments: Comments::Inline,
        writes_null: true,
        renames_with_schema: true,
        backslashes: true,
        ..LISTS
    };

    const ONE_BY_ONE: Ddl = Ddl {
        truncate: "DELETE FROM",
        drops_several: false,
        truncates_several: false,
        alters_several: false,
        cascade: false,
        restart_identity: false,
        comments: Comments::Never,
        auto_increment: None,
        drop_foreign_key: None,
        ..LISTS
    };

    fn table(ident: &str) -> Target {
        Target {
            ident: ident.to_owned(),
            schema: "s".to_owned(),
            name: ident.to_owned(),
            comment: None,
            noun: "TABLE",
            is_table: true,
        }
    }

    fn view(ident: &str) -> Target {
        Target {
            noun: "VIEW",
            is_table: false,
            ..table(ident)
        }
    }

    fn input(name: &str, data_type: &str) -> ColumnInput {
        ColumnInput {
            name: name.to_owned(),
            data_type: data_type.to_owned(),
            nullable: true,
            default: None,
            auto_increment: false,
            comment: None,
        }
    }

    fn key() -> ForeignKeyInput {
        ForeignKeyInput {
            name: Some("orders_customer".to_owned()),
            columns: names(&["customer_id"]),
            references: "ignored here".to_owned(),
            referenced_columns: names(&["id"]),
            on_update: ReferentialAction::NoAction,
            on_delete: ReferentialAction::SetNull,
        }
    }

    fn names(columns: &[&str]) -> Vec<String> {
        columns.iter().map(|&column| column.to_owned()).collect()
    }

    #[test]
    fn drops_relations_of_one_kind_in_one_statement() {
        let targets = [table("a"), view("v"), table("b")];

        let sql = LISTS.drop(&targets, false).unwrap();

        assert_eq!(sql, "DROP TABLE a, b;\nDROP VIEW v;");
    }

    #[test]
    fn drops_one_by_one_where_a_statement_takes_one() {
        let sql = ONE_BY_ONE.drop(&[table("a"), table("b")], false).unwrap();

        assert_eq!(sql, "DROP TABLE a;\nDROP TABLE b;");
    }

    #[test]
    fn adds_cascade_only_where_the_engine_has_it() {
        let targets = [table("a")];

        let sql = [LISTS.drop(&targets, true), ONE_BY_ONE.drop(&targets, true)];

        assert_eq!(
            sql,
            [
                Ok("DROP TABLE a CASCADE;".to_owned()),
                Ok("DROP TABLE a;".to_owned())
            ]
        );
    }

    #[test]
    fn truncates_with_the_words_of_the_engine() {
        let targets = [table("a"), table("b")];

        let sql = [
            LISTS.truncate(&targets, true, true),
            ONE_BY_ONE.truncate(&targets, false, true),
        ];

        assert_eq!(
            sql,
            [
                Ok("TRUNCATE TABLE a, b RESTART IDENTITY CASCADE;".to_owned()),
                Ok("DELETE FROM a;\nDELETE FROM b;".to_owned())
            ]
        );
    }

    #[test]
    fn refuses_to_truncate_a_view() {
        let error = LISTS
            .truncate(&[table("a"), view("v")], false, false)
            .unwrap_err();

        assert_eq!(
            error,
            DriverError::InvalidChange("only a table can be truncated")
        );
    }

    #[test]
    fn drops_columns_with_their_names_quoted() {
        let columns = names(&["note", "odd\"name"]);

        let sql = [
            LISTS.drop_columns(&table("t"), &columns, true),
            ONE_BY_ONE.drop_columns(&table("t"), &columns, false),
        ];

        assert_eq!(
            sql,
            [
                Ok(
                    "ALTER TABLE t DROP COLUMN \"note\" CASCADE, DROP COLUMN \"odd\"\"name\" CASCADE;"
                        .to_owned()
                ),
                Ok(
                    "ALTER TABLE t DROP COLUMN \"note\";\nALTER TABLE t DROP COLUMN \"odd\"\"name\";"
                        .to_owned()
                )
            ]
        );
    }

    #[test]
    fn refuses_a_change_that_names_nothing() {
        let errors = [
            LISTS.drop(&[], false),
            LISTS.truncate(&[], false, false),
            ONE_BY_ONE.truncate(&[], false, false),
            LISTS.drop_columns(&table("t"), &[], false),
            ONE_BY_ONE.drop_columns(&table("t"), &[], false),
        ];

        assert!(
            errors.iter().all(|error| *error == Err(NOTHING_PICKED)),
            "{errors:?}"
        );
    }

    #[test]
    fn puts_the_columns_of_an_index_together() {
        let part = |name: &str, column: &str| IndexColumn {
            name: name.to_owned(),
            unique: name == "orders_pkey",
            primary: name == "orders_pkey",
            can_drop: true,
            method: None,
            column: column.to_owned(),
        };

        let found = indexes([
            part("orders_pkey", "id"),
            part("by_day", "day"),
            part("by_day", "status"),
        ]);

        let columns: Vec<_> = found
            .iter()
            .map(|index| (index.name.as_str(), index.columns.join(","), index.primary))
            .collect();
        assert_eq!(
            columns,
            [
                ("orders_pkey", "id".to_owned(), true),
                ("by_day", "day,status".to_owned(), false)
            ]
        );
    }

    #[test]
    fn keeps_two_keys_without_a_name_apart() {
        let part = |key: &str, column: &str| KeyColumn {
            key: key.to_owned(),
            name: None,
            column: column.to_owned(),
            references: "customers".to_owned(),
            referenced_column: "id".to_owned(),
            on_update: "NO ACTION".to_owned(),
            on_delete: "CASCADE".to_owned(),
        };

        let found = foreign_keys([part("0", "buyer"), part("1", "seller")]);

        let columns: Vec<_> = found.iter().map(|key| key.columns.join(",")).collect();
        assert_eq!(columns, ["buyer", "seller"]);
    }

    #[test]
    fn creates_a_table_with_its_key_and_its_comments() {
        let id = ColumnInput {
            nullable: false,
            auto_increment: true,
            ..input("id", "bigint")
        };
        let state = ColumnInput {
            default: Some("'new'".to_owned()),
            comment: Some("It's \\ here".to_owned()),
            ..input("state", "text")
        };
        let create = |ddl: &Ddl| {
            ddl.create_table(
                "s",
                "t",
                Some("All of them"),
                &[id.clone(), state.clone()],
                &names(&["id"]),
            )
            .unwrap()
        };

        let sql = [create(&LISTS), create(&INLINE), create(&ONE_BY_ONE)];

        assert_eq!(
            sql,
            [
                "CREATE TABLE s.\"t\" (\n  \"id\" bigint NOT NULL IDENTITY,\n  \"state\" text DEFAULT 'new',\n  PRIMARY KEY (\"id\")\n);\n\
                 COMMENT ON TABLE s.\"t\" IS 'All of them';\n\
                 COMMENT ON COLUMN s.\"t\".\"state\" IS 'It''s \\ here';",
                "CREATE TABLE s.\"t\" (\n  \"id\" bigint NOT NULL IDENTITY,\n  \"state\" text NULL DEFAULT 'new' COMMENT 'It''s \\\\ here',\n  PRIMARY KEY (\"id\")\n) COMMENT = 'All of them';",
                "CREATE TABLE s.\"t\" (\n  \"id\" bigint NOT NULL,\n  \"state\" text DEFAULT 'new',\n  PRIMARY KEY (\"id\")\n);",
            ]
        );
    }

    #[test]
    fn refuses_a_type_or_default_that_leaves_its_place() {
        let refused = [
            input("a", "text); DROP TABLE t"),
            input("a", "text -- "),
            input("a", " "),
            ColumnInput {
                default: Some("'open".to_owned()),
                ..input("a", "text")
            },
            input(" ", "text"),
        ];

        for column in refused {
            assert!(
                LISTS.add_column(&table("t"), &column).is_err(),
                "{column:?}"
            );
        }
    }

    #[test]
    fn renames_a_table_and_changes_its_comment() {
        let edit = |ddl: &Ddl| ddl.edit_table(&table("t"), "new", Some("Now with one"));

        let sql = [edit(&LISTS), edit(&INLINE), edit(&ONE_BY_ONE)];

        assert_eq!(
            sql,
            [
                Ok(
                    "COMMENT ON TABLE t IS 'Now with one';\nALTER TABLE t RENAME TO \"new\";"
                        .to_owned()
                ),
                Ok(
                    "ALTER TABLE t COMMENT = 'Now with one';\nALTER TABLE t RENAME TO s.\"new\";"
                        .to_owned()
                ),
                Ok("ALTER TABLE t RENAME TO \"new\";".to_owned()),
            ]
        );
    }

    #[test]
    fn refuses_to_save_a_table_that_did_not_change() {
        let error = LISTS.edit_table(&table("t"), "t", None).unwrap_err();

        assert_eq!(error, DriverError::InvalidChange("nothing was changed"));
    }

    #[test]
    fn adds_a_foreign_key_and_writes_only_the_rules_that_do_something() {
        let sql = LISTS.add_foreign_key(&table("orders"), &table("customers"), &key());

        assert_eq!(
            sql.unwrap(),
            "ALTER TABLE orders ADD CONSTRAINT \"orders_customer\" FOREIGN KEY (\"customer_id\") \
             REFERENCES customers (\"id\") ON DELETE SET NULL;"
        );
    }

    #[test]
    fn refuses_a_foreign_key_whose_columns_do_not_pair_up() {
        let mut uneven = key();
        uneven.columns.push("shop_id".to_owned());

        let sql = LISTS.add_foreign_key(&table("orders"), &table("customers"), &uneven);

        assert!(sql.is_err(), "{sql:?}");
    }

    #[test]
    fn refuses_a_foreign_key_where_the_engine_cannot_add_one() {
        let sql = ONE_BY_ONE.add_foreign_key(&table("orders"), &table("customers"), &key());

        assert_eq!(sql, Err(UNSUPPORTED));
    }

    #[test]
    fn adds_a_check_with_or_without_a_name() {
        let sql = [
            LISTS.add_check(&table("t"), Some("positive"), "a > 0"),
            LISTS.add_check(&table("t"), None, "a > 0"),
        ];

        assert_eq!(
            sql,
            [
                Ok("ALTER TABLE t ADD CONSTRAINT \"positive\" CHECK (a > 0);".to_owned()),
                Ok("ALTER TABLE t ADD CHECK (a > 0);".to_owned())
            ]
        );
    }

    #[test]
    fn refuses_a_check_that_is_no_condition_or_that_the_engine_cannot_add() {
        let refused = [
            LISTS.add_check(&table("t"), None, " "),
            LISTS.add_check(&table("t"), None, "a > 0); DROP TABLE t"),
            ONE_BY_ONE.add_check(&table("t"), None, "a > 0"),
        ];

        assert!(refused.iter().all(Result::is_err), "{refused:?}");
    }
}
