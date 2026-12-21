use std::collections::HashMap;

use dbrew_core::{ColumnDetails, ForeignKey, TableDetails};

/// One column as an engine reads it, with the row estimate of its table.
pub(crate) struct DetailRow {
    pub table: String,
    pub rows: Option<f64>,
    pub column: ColumnDetails,
}

/// Groups the columns by table. The columns of a table follow each other.
pub(crate) fn table_details(rows: impl IntoIterator<Item = DetailRow>) -> Vec<TableDetails> {
    let mut tables: Vec<TableDetails> = Vec::new();
    for row in rows {
        match tables.last_mut() {
            Some(table) if table.table == row.table => table.columns.push(row.column),
            _ => tables.push(TableDetails {
                table: row.table,
                rows: row.rows,
                columns: vec![row.column],
            }),
        }
    }
    tables
}

/// One column of an index. A part of an index on an expression has no column name.
pub(crate) struct IndexPart {
    pub table: String,
    pub index: String,
    pub unique: bool,
    pub column: Option<String>,
}

struct Index {
    unique: bool,
    columns: Vec<Option<String>>,
}

impl Index {
    fn starts_with(&self, column: &str) -> bool {
        self.columns.first().and_then(Option::as_deref) == Some(column)
    }
}

/// The indexes of each table, by table id.
pub(crate) struct Indexes(HashMap<String, Vec<Index>>);

impl Indexes {
    /// The parts of an index follow each other, in order.
    pub(crate) fn new(parts: impl IntoIterator<Item = IndexPart>) -> Self {
        let mut tables: HashMap<String, Vec<(String, Index)>> = HashMap::new();
        for part in parts {
            let indexes = tables.entry(part.table).or_default();
            match indexes.last_mut() {
                Some((name, index)) if *name == part.index => index.columns.push(part.column),
                _ => indexes.push((
                    part.index,
                    Index {
                        unique: part.unique,
                        columns: vec![part.column],
                    },
                )),
            }
        }
        Self(
            tables
                .into_iter()
                .map(|(table, indexes)| {
                    (table, indexes.into_iter().map(|(_, index)| index).collect())
                })
                .collect(),
        )
    }

    fn of(&self, table: &str) -> &[Index] {
        self.0.get(table).map(Vec::as_slice).unwrap_or_default()
    }

    /// A column is unique when a unique index covers it alone, and indexed when an index starts
    /// with it.
    pub(crate) fn column(&self, table: &str, name: String, nullable: bool) -> ColumnDetails {
        let own = self.of(table);
        ColumnDetails {
            unique: own
                .iter()
                .any(|index| index.unique && index.columns.len() == 1 && index.starts_with(&name)),
            indexed: own.iter().any(|index| index.starts_with(&name)),
            nullable,
            name,
        }
    }

    /// Whether a whole unique index lies inside the columns.
    fn unique_within(&self, table: &str, columns: &[String]) -> bool {
        self.of(table).iter().any(|index| {
            index.unique
                && index
                    .columns
                    .iter()
                    .all(|column| column.as_ref().is_some_and(|name| columns.contains(name)))
        })
    }
}

/// One column of a foreign key. `constraint` tells the keys of a table apart.
pub(crate) struct ForeignKeyPart {
    pub table: String,
    pub constraint: String,
    pub column: String,
    pub references: String,
    pub referenced_column: String,
    pub nullable: bool,
}

/// The parts of a key follow each other, in order. A key is unique when a whole unique index
/// lies inside its columns, and takes NULL when one of its columns does.
pub(crate) fn foreign_keys(
    parts: impl IntoIterator<Item = ForeignKeyPart>,
    indexes: &Indexes,
) -> Vec<ForeignKey> {
    let mut keys: Vec<(String, ForeignKey)> = Vec::new();
    for part in parts {
        match keys.last_mut() {
            Some((constraint, key))
                if *constraint == part.constraint && key.table == part.table =>
            {
                key.columns.push(part.column);
                key.referenced_columns.push(part.referenced_column);
                key.nullable |= part.nullable;
            }
            _ => keys.push((
                part.constraint,
                ForeignKey {
                    table: part.table,
                    columns: vec![part.column],
                    references: part.references,
                    referenced_columns: vec![part.referenced_column],
                    unique: false,
                    nullable: part.nullable,
                },
            )),
        }
    }
    keys.into_iter()
        .map(|(_, mut key)| {
            key.unique = indexes.unique_within(&key.table, &key.columns);
            key
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(table: &str, column: &str) -> DetailRow {
        DetailRow {
            table: table.to_owned(),
            rows: Some(3.0),
            column: ColumnDetails {
                name: column.to_owned(),
                nullable: false,
                unique: false,
                indexed: false,
            },
        }
    }

    #[test]
    fn groups_the_columns_of_each_table_in_their_order() {
        let tables = table_details([row("a", "id"), row("a", "name"), row("b", "id")]);

        let found: Vec<_> = tables
            .iter()
            .map(|table| {
                let names: Vec<_> = table.columns.iter().map(|c| c.name.as_str()).collect();
                (table.table.as_str(), names)
            })
            .collect();
        assert_eq!(found, [("a", vec!["id", "name"]), ("b", vec!["id"])]);
    }
}
