use dbrew_core::{Property, Routine, RoutineKind, SchemaObjects, Trigger};
use sqlx::MySqlPool;

use super::{quote, table_id};
use crate::DriverError;
use crate::sql::unquote;

// The definition is NULL when the user may not read it.
const ROUTINES: &str = "SELECT SPECIFIC_NAME AS name, ROUTINE_TYPE = 'PROCEDURE' AS is_procedure, \
            DTD_IDENTIFIER AS returns_type, IS_DETERMINISTIC = 'YES' AS is_deterministic, \
            SQL_DATA_ACCESS AS data_access, SECURITY_TYPE AS security, DEFINER AS definer, \
            ROUTINE_COMMENT AS comment, ROUTINE_DEFINITION AS body \
     FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = ? \
     ORDER BY ROUTINE_NAME, ROUTINE_TYPE";

// Position 0 is what a function returns.
const PARAMETERS: &str = "SELECT SPECIFIC_NAME AS routine, \
            ROUTINE_TYPE = 'PROCEDURE' AS is_procedure, PARAMETER_MODE AS mode, \
            PARAMETER_NAME AS name, DTD_IDENTIFIER AS data_type \
     FROM information_schema.PARAMETERS WHERE SPECIFIC_SCHEMA = ? AND ORDINAL_POSITION > 0 \
     ORDER BY SPECIFIC_NAME, ROUTINE_TYPE, ORDINAL_POSITION";

const TRIGGERS: &str = "SELECT TRIGGER_NAME AS name, EVENT_OBJECT_SCHEMA AS table_schema, \
            EVENT_OBJECT_TABLE AS table_name, ACTION_TIMING AS timing, \
            EVENT_MANIPULATION AS event, ACTION_STATEMENT AS body \
     FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = ? \
     ORDER BY EVENT_OBJECT_TABLE, ACTION_TIMING DESC, EVENT_MANIPULATION, ACTION_ORDER";

#[derive(sqlx::FromRow)]
struct RoutineRow {
    name: String,
    is_procedure: bool,
    returns_type: Option<String>,
    is_deterministic: bool,
    data_access: String,
    security: String,
    definer: String,
    comment: String,
    body: Option<String>,
}

#[derive(sqlx::FromRow)]
struct ParameterRow {
    routine: String,
    is_procedure: bool,
    mode: Option<String>,
    name: Option<String>,
    data_type: String,
}

#[derive(sqlx::FromRow)]
struct TriggerRow {
    name: String,
    table_schema: String,
    table_name: String,
    timing: String,
    event: String,
    body: String,
}

/// `information_schema` has the body and the parts of the head, so the statement is put together
/// again: `SHOW CREATE` would take a query for every routine.
fn source(row: &RoutineRow, arguments: &str, body: &str) -> String {
    let noun = if row.is_procedure {
        "PROCEDURE"
    } else {
        "FUNCTION"
    };
    let mut sql = format!("CREATE {noun} {}({arguments})", quote(&row.name));
    if let Some(returns) = row.returns_type.as_deref().filter(|_| !row.is_procedure) {
        sql.push_str(&format!(" RETURNS {returns}"));
    }
    if row.is_deterministic {
        sql.push_str("\n    DETERMINISTIC");
    }
    if row.data_access != "CONTAINS SQL" {
        sql.push_str(&format!("\n    {}", row.data_access));
    }
    if row.security == "INVOKER" {
        sql.push_str("\n    SQL SECURITY INVOKER");
    }
    format!("{sql}\n{body}")
}

fn routine(schema: &str, row: RoutineRow, parameters: &[ParameterRow]) -> Routine {
    let arguments: Vec<String> = parameters
        .iter()
        .filter(|entry| entry.routine == row.name && entry.is_procedure == row.is_procedure)
        .map(|entry| {
            // A function takes only IN, and does not write it.
            let mode = entry.mode.as_deref().filter(|_| row.is_procedure);
            [mode, entry.name.as_deref(), Some(&entry.data_type)]
                .into_iter()
                .flatten()
                .collect::<Vec<_>>()
                .join(" ")
        })
        .collect();
    let arguments = arguments.join(", ");
    let source = row
        .body
        .as_deref()
        .map(|body| source(&row, &arguments, body));
    let kind = if row.is_procedure {
        ("procedure", RoutineKind::Procedure)
    } else {
        ("function", RoutineKind::Function)
    };
    let yes_no = if row.is_deterministic { "Yes" } else { "No" };
    let security = if row.security == "INVOKER" {
        "Invoker"
    } else {
        "Definer"
    };
    Routine {
        id: format!("{}/{}/{}", quote(schema), kind.0, quote(&row.name)),
        kind: kind.1,
        arguments,
        returns: row.returns_type.filter(|_| !row.is_procedure),
        language: "SQL".to_owned(),
        comment: Some(row.comment).filter(|comment| !comment.is_empty()),
        properties: vec![
            Property::new("Deterministic", yes_no),
            Property::new("Security", security),
            Property::new("Definer", row.definer),
        ],
        name: row.name,
        source,
    }
}

fn trigger(row: TriggerRow) -> Trigger {
    let table = table_id(&row.table_schema, &row.table_name);
    Trigger {
        id: format!("{table}/{}", row.name),
        source: format!(
            "CREATE TRIGGER {} {} {} ON {}\nFOR EACH ROW\n{}",
            quote(&row.name),
            row.timing,
            row.event,
            quote(&row.table_name),
            row.body
        ),
        table,
        name: row.name,
        table_name: row.table_name,
        timing: row.timing,
        events: row
            .event
            .split(',')
            .map(|event| event.trim().to_owned())
            .collect(),
        enabled: true,
        function: None,
    }
}

pub(super) async fn load(pool: &MySqlPool, id: &str) -> Result<SchemaObjects, DriverError> {
    let schema = unquote(id, '`').ok_or_else(|| DriverError::UnknownSchema(id.to_owned()))?;
    let routines: Vec<RoutineRow> = sqlx::query_as(ROUTINES)
        .bind(&schema)
        .fetch_all(pool)
        .await?;
    let parameters: Vec<ParameterRow> = sqlx::query_as(PARAMETERS)
        .bind(&schema)
        .fetch_all(pool)
        .await?;
    let triggers: Vec<TriggerRow> = sqlx::query_as(TRIGGERS)
        .bind(&schema)
        .fetch_all(pool)
        .await?;
    Ok(SchemaObjects {
        routines: Some(
            routines
                .into_iter()
                .map(|row| routine(&schema, row, &parameters))
                .collect(),
        ),
        triggers: triggers.into_iter().map(trigger).collect(),
        // An enum belongs to its column.
        enums: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(is_procedure: bool) -> RoutineRow {
        RoutineRow {
            name: "total".to_owned(),
            is_procedure,
            returns_type: (!is_procedure).then(|| "decimal(10,2)".to_owned()),
            is_deterministic: !is_procedure,
            data_access: "READS SQL DATA".to_owned(),
            security: "DEFINER".to_owned(),
            definer: "shop@%".to_owned(),
            comment: String::new(),
            body: Some("RETURN price * 2".to_owned()),
        }
    }

    fn parameter(is_procedure: bool, mode: &str) -> ParameterRow {
        ParameterRow {
            routine: "total".to_owned(),
            is_procedure,
            mode: Some(mode.to_owned()),
            name: Some("price".to_owned()),
            data_type: "int".to_owned(),
        }
    }

    #[test]
    fn puts_the_statement_of_a_function_together() {
        let parameters = [parameter(false, "IN"), parameter(true, "OUT")];

        let function = routine("shop", row(false), &parameters);

        assert_eq!(
            function.source.as_deref(),
            Some(
                "CREATE FUNCTION `total`(price int) RETURNS decimal(10,2)\n    DETERMINISTIC\n    \
                 READS SQL DATA\nRETURN price * 2"
            )
        );
    }

    #[test]
    fn tells_a_procedure_from_a_function_with_its_name() {
        let parameters = [parameter(false, "IN"), parameter(true, "OUT")];

        let procedure = routine("shop", row(true), &parameters);

        assert_eq!(
            (
                procedure.id.as_str(),
                procedure.arguments.as_str(),
                procedure.returns
            ),
            ("`shop`/procedure/`total`", "OUT price int", None)
        );
    }

    #[test]
    fn has_no_source_for_a_routine_the_user_may_not_read() {
        let mut hidden = row(false);
        hidden.body = None;

        assert_eq!(routine("shop", hidden, &[]).source, None);
    }
}
