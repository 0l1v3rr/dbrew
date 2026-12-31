use std::fmt::Write;

use dbrew_core::{ColumnKey, ForeignKey, SchemaNode, SchemaNodeKind};

/// With more tables than this and no filter, only the names are listed.
const FULL_LISTING: usize = 40;

pub(crate) struct SchemaText {
    pub text: String,
    pub tables: usize,
}

fn relations<'a>(nodes: &'a [SchemaNode], found: &mut Vec<&'a SchemaNode>) {
    for node in nodes {
        if matches!(node.kind, SchemaNodeKind::Table | SchemaNodeKind::View) {
            found.push(node);
        } else {
            relations(&node.children, found);
        }
    }
}

/// Whether an AI client means this table or view: by its id, or by its name in any case.
pub(crate) fn is_named(node: &SchemaNode, name: &str) -> bool {
    name == node.id || name.eq_ignore_ascii_case(&node.label)
}

fn heading(node: &SchemaNode) -> String {
    let kind = if node.kind == SchemaNodeKind::View {
        "view"
    } else {
        "table"
    };
    match &node.detail {
        Some(detail) => format!("{} ({kind}, {detail})", node.id),
        None => format!("{} ({kind})", node.id),
    }
}

fn reference(keys: &[ForeignKey], table: &str, column: &str) -> Option<String> {
    keys.iter()
        .filter(|key| key.table == table)
        .find_map(|key| {
            let position = key.columns.iter().position(|name| name == column)?;
            let referenced = key.referenced_columns.get(position)?;
            Some(format!(", references {} ({referenced})", key.references))
        })
}

fn describe(node: &SchemaNode, keys: &[ForeignKey], text: &mut String) {
    let _ = writeln!(text, "{}", heading(node));
    for column in &node.children {
        let SchemaNodeKind::Column { key, .. } = column.kind else {
            continue;
        };
        let data_type = column.detail.as_deref().unwrap_or("unknown type");
        let _ = write!(text, "  {} {data_type}", column.label);
        if key == Some(ColumnKey::Primary) {
            text.push_str(", primary key");
        }
        if let Some(reference) = reference(keys, &node.id, &column.label) {
            text.push_str(&reference);
        }
        text.push('\n');
    }
}

/// What a database with keys has instead of tables, for an AI client.
pub(crate) fn keys_text(schema: &[SchemaNode]) -> String {
    let mut text = String::new();
    for node in schema {
        let detail = node.detail.as_deref().unwrap_or_default();
        let _ = writeln!(text, "{}: {detail}", node.label);
    }
    text.push_str(
        "Redis has keys instead of tables. Pass one Redis command to query, for example \
         `SCAN 0 MATCH user:* COUNT 1000` to list keys (go on with the cursor it returns until \
         that is 0), `TYPE key`, then `GET`, `HGETALL`, `LRANGE key 0 99`, `ZRANGE key 0 99 \
         WITHSCORES` or `XREVRANGE key + - COUNT 100`. KEYS and scripts are not allowed there.",
    );
    text
}

/// The tables and views of a schema tree as text for an AI client: every one with its columns,
/// or only the names when there are many and none were asked for by name.
pub(crate) fn schema_text(
    schema: &[SchemaNode],
    keys: &[ForeignKey],
    only: Option<&[String]>,
) -> SchemaText {
    let mut all = Vec::new();
    relations(schema, &mut all);

    let asked =
        |node: &&SchemaNode| only.is_none_or(|names| names.iter().any(|name| is_named(node, name)));
    let shown: Vec<&SchemaNode> = all.into_iter().filter(asked).collect();

    let mut text = String::new();
    if shown.is_empty() {
        text.push_str(if only.is_some() {
            "No table or view has that name. Call describe_schema without `tables` to list them."
        } else {
            "This database has no tables or views."
        });
    } else if only.is_none() && shown.len() > FULL_LISTING {
        let _ = writeln!(
            text,
            "{} tables and views. Pass the ones you need as `tables` to see their columns.",
            shown.len()
        );
        for node in &shown {
            let _ = writeln!(text, "{}", heading(node));
        }
    } else {
        for node in &shown {
            describe(node, keys, &mut text);
        }
    }
    SchemaText {
        text,
        tables: shown.len(),
    }
}

#[cfg(test)]
mod tests {
    use dbrew_core::DataKind;

    use super::*;

    fn column(table: &str, name: &str, data_type: &str, key: Option<ColumnKey>) -> SchemaNode {
        SchemaNode {
            id: format!("{table}.{name}"),
            label: name.to_owned(),
            kind: SchemaNodeKind::Column {
                data: DataKind::Other,
                key,
            },
            detail: Some(data_type.to_owned()),
            children: Vec::new(),
        }
    }

    fn table(name: &str, columns: Vec<SchemaNode>) -> SchemaNode {
        SchemaNode {
            id: format!("public.{name}"),
            label: name.to_owned(),
            kind: SchemaNodeKind::Table,
            detail: None,
            children: columns,
        }
    }

    fn shop() -> Vec<SchemaNode> {
        let products = table(
            "products",
            vec![
                column("public.products", "id", "bigint", Some(ColumnKey::Primary)),
                column(
                    "public.products",
                    "category_id",
                    "integer",
                    Some(ColumnKey::Foreign),
                ),
                column("public.products", "name", "text", None),
            ],
        );
        let recent = SchemaNode {
            id: "public.recent_orders".to_owned(),
            label: "recent_orders".to_owned(),
            kind: SchemaNodeKind::View,
            detail: Some("materialized".to_owned()),
            children: vec![column("public.recent_orders", "id", "bigint", None)],
        };
        vec![SchemaNode {
            id: "public".to_owned(),
            label: "public".to_owned(),
            kind: SchemaNodeKind::Schema,
            detail: None,
            children: vec![
                products,
                table("categories", Vec::new()),
                SchemaNode {
                    id: "public/views".to_owned(),
                    label: "Views".to_owned(),
                    kind: SchemaNodeKind::Folder,
                    detail: None,
                    children: vec![recent],
                },
            ],
        }]
    }

    fn keys() -> Vec<ForeignKey> {
        vec![ForeignKey {
            table: "public.products".to_owned(),
            columns: vec!["category_id".to_owned()],
            references: "public.categories".to_owned(),
            referenced_columns: vec!["id".to_owned()],
            unique: false,
            nullable: true,
        }]
    }

    #[test]
    fn describes_tables_with_their_columns_keys_and_references() {
        let only = ["products".to_owned()];

        let described = schema_text(&shop(), &keys(), Some(&only));

        assert_eq!(
            described.text,
            "public.products (table)\n\
             \x20 id bigint, primary key\n\
             \x20 category_id integer, references public.categories (id)\n\
             \x20 name text\n"
        );
    }

    #[test]
    fn finds_the_views_inside_folders() {
        let described = schema_text(&shop(), &[], None);

        assert!(
            described
                .text
                .contains("public.recent_orders (view, materialized)\n  id bigint\n"),
            "{}",
            described.text
        );
    }

    #[test]
    fn takes_a_table_by_its_id_too() {
        let only = ["public.categories".to_owned()];

        let described = schema_text(&shop(), &[], Some(&only));

        assert_eq!(
            (described.text.as_str(), described.tables),
            ("public.categories (table)\n", 1)
        );
    }

    #[test]
    fn says_when_no_table_has_the_asked_name() {
        let only = ["nowhere".to_owned()];

        let described = schema_text(&shop(), &[], Some(&only));

        assert!(described.text.starts_with("No table or view has that name"));
    }

    #[test]
    fn lists_only_the_names_of_a_big_schema() {
        let tables = (0..=FULL_LISTING)
            .map(|n| table(&format!("t{n}"), vec![column("t", "id", "bigint", None)]))
            .collect::<Vec<_>>();

        let described = schema_text(&tables, &[], None);

        assert!(
            described.text.contains("public.t0 (table)\n") && !described.text.contains("bigint"),
            "{}",
            described.text
        );
    }

    #[test]
    fn shows_the_columns_of_a_big_schema_for_the_tables_asked_for() {
        let tables = (0..=FULL_LISTING)
            .map(|n| table(&format!("t{n}"), vec![column("t", "id", "bigint", None)]))
            .collect::<Vec<_>>();
        let only = ["t3".to_owned()];

        let described = schema_text(&tables, &[], Some(&only));

        assert_eq!(described.text, "public.t3 (table)\n  id bigint\n");
    }
}
