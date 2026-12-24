use dbrew_core::{
    ColumnUse, EnumType, Property, Routine, RoutineKind, SchemaObjects, Trigger, TriggerFunction,
};
use sqlx::PgPool;

use crate::DriverError;

// The ids are the ones of the schema tree. Functions of an extension are not the user's.
const ROUTINES: &str = "SELECT \
            format('%I.%I(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) AS id, \
            p.proname::text AS name, p.prokind = 'p' AS is_procedure, \
            pg_get_function_arguments(p.oid) AS arguments, pg_get_function_result(p.oid) AS returns, \
            l.lanname::text AS language, p.provolatile::text AS volatility, \
            p.prosecdef AS definer, pg_get_userbyid(p.proowner)::text AS owner, \
            obj_description(p.oid, 'pg_proc') AS comment, pg_get_functiondef(p.oid) AS source \
     FROM pg_proc p \
     JOIN pg_namespace n ON n.oid = p.pronamespace \
     JOIN pg_language l ON l.oid = p.prolang \
     WHERE p.prokind IN ('f', 'p') AND quote_ident(n.nspname) = $1 \
       AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass \
                       AND d.objid = p.oid AND d.deptype = 'e') \
     ORDER BY p.proname, id";

// A partition has a copy of every trigger of its parent: those are left out.
const TRIGGERS: &str = "SELECT t.tgname::text AS name, \
            quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS table_id, \
            c.relname::text AS table_name, t.tgtype::int4 AS kind, t.tgenabled <> 'D' AS enabled, \
            pg_get_triggerdef(t.oid, true) AS source, \
            format('%I.%I(%s)', pn.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) \
              AS function_id, \
            p.proname::text AS function_name, pg_get_functiondef(p.oid) AS function_source \
     FROM pg_trigger t \
     JOIN pg_class c ON c.oid = t.tgrelid \
     JOIN pg_namespace n ON n.oid = c.relnamespace \
     JOIN pg_proc p ON p.oid = t.tgfoid \
     JOIN pg_namespace pn ON pn.oid = p.pronamespace \
     WHERE NOT t.tgisinternal AND t.tgparentid = 0 AND quote_ident(n.nspname) = $1 \
     ORDER BY c.relname, t.tgname";

const ENUMS: &str = "SELECT t.oid::int8 AS id, t.typname::text AS name, \
            obj_description(t.oid, 'pg_type') AS comment, \
            ARRAY(SELECT e.enumlabel::text FROM pg_enum e WHERE e.enumtypid = t.oid \
                  ORDER BY e.enumsortorder) AS labels \
     FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace \
     WHERE t.typtype = 'e' AND quote_ident(n.nspname) = $1 \
     ORDER BY t.typname";

// A column of an array of the type uses it too. The columns can be in any schema.
const ENUM_USES: &str = "SELECT t.oid::int8 AS enum_id, \
            quote_ident(cn.nspname) || '.' || quote_ident(c.relname) AS table_id, \
            c.relname::text AS table_name, a.attname::text AS column_name \
     FROM pg_type t \
     JOIN pg_namespace n ON n.oid = t.typnamespace \
     JOIN pg_attribute a ON a.atttypid IN (t.oid, t.typarray) \
     JOIN pg_class c ON c.oid = a.attrelid \
     JOIN pg_namespace cn ON cn.oid = c.relnamespace \
     WHERE t.typtype = 'e' AND quote_ident(n.nspname) = $1 AND NOT a.attisdropped \
       AND c.relkind IN ('r', 'p', 'f') AND NOT c.relispartition \
     ORDER BY c.relname, a.attnum";

#[derive(sqlx::FromRow)]
struct RoutineRow {
    id: String,
    name: String,
    is_procedure: bool,
    arguments: String,
    returns: Option<String>,
    language: String,
    volatility: String,
    definer: bool,
    owner: Option<String>,
    comment: Option<String>,
    source: Option<String>,
}

#[derive(sqlx::FromRow)]
struct TriggerRow {
    name: String,
    table_id: String,
    table_name: String,
    kind: i32,
    enabled: bool,
    source: String,
    function_id: String,
    function_name: String,
    function_source: String,
}

#[derive(sqlx::FromRow)]
struct EnumRow {
    id: i64,
    name: String,
    comment: Option<String>,
    labels: Vec<String>,
}

#[derive(sqlx::FromRow)]
struct EnumUseRow {
    enum_id: i64,
    table_id: String,
    table_name: String,
    column_name: String,
}

fn routine(row: RoutineRow) -> Routine {
    let mut properties = Vec::new();
    if !row.is_procedure {
        let volatility = match row.volatility.as_str() {
            "i" => "Immutable",
            "s" => "Stable",
            _ => "Volatile",
        };
        properties.push(Property::new("Volatility", volatility));
    }
    let security = if row.definer { "Definer" } else { "Invoker" };
    properties.push(Property::new("Security", security));
    if let Some(owner) = row.owner {
        properties.push(Property::new("Owner", owner));
    }
    Routine {
        id: row.id,
        name: row.name,
        kind: if row.is_procedure {
            RoutineKind::Procedure
        } else {
            RoutineKind::Function
        },
        arguments: row.arguments,
        returns: row.returns,
        language: row.language,
        comment: row.comment,
        properties,
        source: row.source,
    }
}

/// When a trigger runs, from the bits of `pg_trigger.tgtype`.
fn moment(kind: i32) -> (&'static str, Vec<String>) {
    let timing = if kind & 2 != 0 {
        "BEFORE"
    } else if kind & 64 != 0 {
        "INSTEAD OF"
    } else {
        "AFTER"
    };
    let events = [
        (4, "INSERT"),
        (16, "UPDATE"),
        (8, "DELETE"),
        (32, "TRUNCATE"),
    ]
    .into_iter()
    .filter(|(bit, _)| kind & bit != 0)
    .map(|(_, event)| event.to_owned())
    .collect();
    (timing, events)
}

fn trigger(row: TriggerRow) -> Trigger {
    let (timing, events) = moment(row.kind);
    Trigger {
        id: format!("{}/{}", row.table_id, row.name),
        name: row.name,
        table: row.table_id,
        table_name: row.table_name,
        timing: timing.to_owned(),
        events,
        enabled: row.enabled,
        source: row.source,
        function: Some(TriggerFunction {
            id: row.function_id,
            name: row.function_name,
            source: row.function_source,
        }),
    }
}

pub(super) async fn load(pool: &PgPool, schema: &str) -> Result<SchemaObjects, DriverError> {
    let routines: Vec<RoutineRow> = sqlx::query_as(ROUTINES)
        .bind(schema)
        .fetch_all(pool)
        .await?;
    let triggers: Vec<TriggerRow> = sqlx::query_as(TRIGGERS)
        .bind(schema)
        .fetch_all(pool)
        .await?;
    let enums: Vec<EnumRow> = sqlx::query_as(ENUMS).bind(schema).fetch_all(pool).await?;
    let uses: Vec<EnumUseRow> = sqlx::query_as(ENUM_USES)
        .bind(schema)
        .fetch_all(pool)
        .await?;
    Ok(SchemaObjects {
        routines: Some(routines.into_iter().map(routine).collect()),
        triggers: triggers.into_iter().map(trigger).collect(),
        enums: Some(
            enums
                .into_iter()
                .map(|row| EnumType {
                    used_by: uses
                        .iter()
                        .filter(|entry| entry.enum_id == row.id)
                        .map(|entry| ColumnUse {
                            table: entry.table_id.clone(),
                            table_name: entry.table_name.clone(),
                            column: entry.column_name.clone(),
                        })
                        .collect(),
                    name: row.name,
                    comment: row.comment,
                    values: row.labels,
                })
                .collect(),
        ),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_when_a_trigger_runs_from_its_bits() {
        let cases = [
            (1 | 2 | 4 | 16, "BEFORE", vec!["INSERT", "UPDATE"]),
            (1 | 16, "AFTER", vec!["UPDATE"]),
            (1 | 64 | 8, "INSTEAD OF", vec!["DELETE"]),
            (32, "AFTER", vec!["TRUNCATE"]),
        ];

        for (kind, timing, events) in cases {
            let events: Vec<_> = events.into_iter().map(str::to_owned).collect();
            assert_eq!(moment(kind), (timing, events), "{kind}");
        }
    }
}
