use dbrew_core::{ColumnDetails, TableDetails};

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
