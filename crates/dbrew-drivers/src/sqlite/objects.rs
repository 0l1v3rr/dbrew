use dbrew_core::{SchemaObjects, Trigger};
use sqlx::SqlitePool;

use super::{DIALECT, SCHEMA, quote, table_id};
use crate::DriverError;
use crate::sql::words;

const TRIGGERS: &str = "SELECT name, tbl_name AS table_name, sql AS source FROM sqlite_schema \
     WHERE type = 'trigger' ORDER BY tbl_name, name";

#[derive(sqlx::FromRow)]
struct TriggerRow {
    name: String,
    table_name: String,
    source: String,
}

/// When a trigger runs, from its statement: SQLite keeps nothing else. A trigger that does not
/// say runs before.
fn moment(sql: &str) -> (&'static str, Vec<String>) {
    let mut timing = "BEFORE";
    for word in words(sql, &DIALECT) {
        match word.as_str() {
            "AFTER" => timing = "AFTER",
            "INSTEAD" => timing = "INSTEAD OF",
            "INSERT" | "UPDATE" | "DELETE" => return (timing, vec![word]),
            _ => {}
        }
    }
    (timing, Vec::new())
}

fn trigger(row: TriggerRow) -> Trigger {
    let table = table_id(&row.table_name);
    let (timing, events) = moment(&row.source);
    Trigger {
        id: format!("{table}/{}", row.name),
        name: row.name,
        table,
        table_name: row.table_name,
        timing: timing.to_owned(),
        events,
        enabled: true,
        source: row.source,
        function: None,
    }
}

pub(super) async fn load(pool: &SqlitePool, id: &str) -> Result<SchemaObjects, DriverError> {
    if id != quote(SCHEMA) {
        return Err(DriverError::UnknownSchema(id.to_owned()));
    }
    let triggers: Vec<TriggerRow> = sqlx::query_as(TRIGGERS).fetch_all(pool).await?;
    Ok(SchemaObjects {
        routines: None,
        triggers: triggers.into_iter().map(trigger).collect(),
        enums: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_when_a_trigger_runs_from_its_statement() {
        let cases = [
            (
                "CREATE TRIGGER \"after insert\" UPDATE OF a ON t BEGIN DELETE FROM x; END",
                "BEFORE",
                "UPDATE",
            ),
            (
                "create trigger log_it after insert on t begin select 1; end",
                "AFTER",
                "INSERT",
            ),
            (
                "CREATE TRIGGER IF NOT EXISTS v INSTEAD OF DELETE ON t BEGIN SELECT 1; END",
                "INSTEAD OF",
                "DELETE",
            ),
        ];

        for (sql, timing, event) in cases {
            assert_eq!(moment(sql), (timing, vec![event.to_owned()]), "{sql}");
        }
    }
}
