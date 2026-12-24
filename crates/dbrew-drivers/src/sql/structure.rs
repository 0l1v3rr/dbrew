//! What the engines share of the Structure tab: the SQL of a change, and how the catalog rows of
//! indexes and foreign keys, one per column, become one item each.

use dbrew_core::{ForeignKeyStructure, IndexStructure};

use super::quote;
use crate::DriverError;

/// A relation a change names, as its engine found it in the catalog.
pub(crate) struct Target {
    /// The quoted name, built from the catalog and never from what the caller sent.
    pub ident: String,
    /// What `DROP` calls it: `TABLE`, `VIEW`.
    pub noun: &'static str,
    pub is_table: bool,
}

/// How an engine writes the changes.
pub(crate) struct Ddl {
    pub quote: char,
    /// What deletes every row of a table.
    pub truncate: &'static str,
    /// One `DROP` takes several relations, so tables that point to each other go together.
    pub drops_several: bool,
    pub truncates_several: bool,
    /// One `ALTER TABLE` drops several columns.
    pub alters_several: bool,
    pub cascade: bool,
}

const NOTHING_PICKED: DriverError = DriverError::InvalidChange("nothing was picked to change");

impl Ddl {
    fn suffix(&self, cascade: bool) -> &'static str {
        if cascade && self.cascade {
            " CASCADE"
        } else {
            ""
        }
    }

    pub(crate) fn drop(&self, targets: &[Target], cascade: bool) -> Result<String, DriverError> {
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

    pub(crate) fn truncate(
        &self,
        targets: &[Target],
        cascade: bool,
    ) -> Result<String, DriverError> {
        if targets.is_empty() {
            return Err(NOTHING_PICKED);
        }
        if targets.iter().any(|target| !target.is_table) {
            return Err(DriverError::InvalidChange("only a table can be truncated"));
        }
        let idents: Vec<&str> = targets.iter().map(|target| target.ident.as_str()).collect();
        Ok(statements(
            self.truncate,
            &idents,
            self.truncates_several,
            self.suffix(cascade),
        )
        .join("\n"))
    }

    pub(crate) fn drop_columns(
        &self,
        target: &Target,
        columns: &[String],
        cascade: bool,
    ) -> Result<String, DriverError> {
        if columns.is_empty() {
            return Err(NOTHING_PICKED);
        }
        if !target.is_table {
            return Err(DriverError::InvalidChange(
                "only a table has columns to drop",
            ));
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

    const LISTS: Ddl = Ddl {
        quote: '"',
        truncate: "TRUNCATE TABLE",
        drops_several: true,
        truncates_several: true,
        alters_several: true,
        cascade: true,
    };

    const ONE_BY_ONE: Ddl = Ddl {
        quote: '"',
        truncate: "DELETE FROM",
        drops_several: false,
        truncates_several: false,
        alters_several: false,
        cascade: false,
    };

    fn table(ident: &str) -> Target {
        Target {
            ident: ident.to_owned(),
            noun: "TABLE",
            is_table: true,
        }
    }

    fn view(ident: &str) -> Target {
        Target {
            ident: ident.to_owned(),
            noun: "VIEW",
            is_table: false,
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
            LISTS.truncate(&targets, true),
            ONE_BY_ONE.truncate(&targets, false),
        ];

        assert_eq!(
            sql,
            [
                Ok("TRUNCATE TABLE a, b CASCADE;".to_owned()),
                Ok("DELETE FROM a;\nDELETE FROM b;".to_owned())
            ]
        );
    }

    #[test]
    fn refuses_to_truncate_a_view() {
        let error = LISTS.truncate(&[table("a"), view("v")], false).unwrap_err();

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
            LISTS.truncate(&[], false),
            ONE_BY_ONE.truncate(&[], false),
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
}
