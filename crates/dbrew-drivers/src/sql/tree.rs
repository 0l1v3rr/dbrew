use std::collections::HashMap;

use dbrew_core::{SchemaNode, SchemaNodeKind};

/// The nodes an engine read from its catalog, each with the id of its parent: schemas, tables
/// and views (their kind tells which), columns and functions.
#[derive(Default)]
pub(crate) struct Catalog {
    pub schemas: Vec<SchemaNode>,
    pub relations: Vec<(String, SchemaNode)>,
    pub columns: Vec<(String, SchemaNode)>,
    pub functions: Vec<(String, SchemaNode)>,
}

fn folder(
    schema_id: &str,
    slug: &str,
    label: &str,
    children: Vec<SchemaNode>,
) -> Option<SchemaNode> {
    if children.is_empty() {
        return None;
    }
    Some(SchemaNode {
        id: format!("{schema_id}/{slug}"),
        label: label.to_owned(),
        kind: SchemaNodeKind::Folder,
        detail: None,
        children,
    })
}

fn by_parent(nodes: Vec<(String, SchemaNode)>) -> HashMap<String, Vec<SchemaNode>> {
    let mut children: HashMap<String, Vec<SchemaNode>> = HashMap::new();
    for (parent, node) in nodes {
        children.entry(parent).or_default().push(node);
    }
    children
}

/// Schemas hold their tables, then a Views and a Functions folder when there is something in them.
pub(crate) fn tree(catalog: Catalog) -> Vec<SchemaNode> {
    let mut columns_of = by_parent(catalog.columns);
    let (views, tables): (Vec<_>, Vec<_>) = catalog
        .relations
        .into_iter()
        .map(|(schema, mut node)| {
            node.children = columns_of.remove(&node.id).unwrap_or_default();
            (schema, node)
        })
        .partition(|(_, node)| node.kind == SchemaNodeKind::View);
    let mut tables_of = by_parent(tables);
    let mut views_of = by_parent(views);
    let mut functions_of = by_parent(catalog.functions);

    catalog
        .schemas
        .into_iter()
        .map(|mut schema| {
            let id = schema.id.clone();
            let mut children = tables_of.remove(&id).unwrap_or_default();
            let views = views_of.remove(&id).unwrap_or_default();
            let functions = functions_of.remove(&id).unwrap_or_default();
            children.extend(folder(&id, "views", "Views", views));
            children.extend(folder(&id, "functions", "Functions", functions));
            schema.children = children;
            schema
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use dbrew_core::DataKind;

    use super::*;

    fn node(id: &str, kind: SchemaNodeKind) -> SchemaNode {
        SchemaNode {
            id: id.to_owned(),
            label: id.rsplit('.').next().unwrap_or(id).to_owned(),
            kind,
            detail: None,
            children: Vec::new(),
        }
    }

    fn relation(schema: &str, name: &str, kind: SchemaNodeKind) -> (String, SchemaNode) {
        (schema.to_owned(), node(&format!("{schema}.{name}"), kind))
    }

    fn labels(nodes: &[SchemaNode]) -> Vec<&str> {
        nodes.iter().map(|node| node.label.as_str()).collect()
    }

    #[test]
    fn puts_tables_first_then_the_views_and_functions_folders() {
        let nodes = tree(Catalog {
            schemas: vec![node("public", SchemaNodeKind::Schema)],
            relations: vec![
                relation("public", "revenue", SchemaNodeKind::View),
                relation("public", "orders", SchemaNodeKind::Table),
            ],
            functions: vec![relation("public", "total", SchemaNodeKind::Function)],
            ..Catalog::default()
        });

        assert_eq!(labels(&nodes[0].children), ["orders", "Views", "Functions"]);
    }

    #[test]
    fn leaves_out_the_folders_of_a_schema_without_views_or_functions() {
        let nodes = tree(Catalog {
            schemas: vec![
                node("public", SchemaNodeKind::Schema),
                node("empty", SchemaNodeKind::Schema),
            ],
            relations: vec![relation("public", "orders", SchemaNodeKind::Table)],
            ..Catalog::default()
        });

        assert_eq!(
            (labels(&nodes[0].children), nodes[1].children.len()),
            (vec!["orders"], 0)
        );
    }

    #[test]
    fn gives_each_relation_its_own_columns() {
        let column = |relation: &str, name: &str| {
            (
                relation.to_owned(),
                node(
                    &format!("{relation}.{name}"),
                    SchemaNodeKind::Column {
                        data: DataKind::Other,
                        key: None,
                    },
                ),
            )
        };
        let nodes = tree(Catalog {
            schemas: vec![
                node("public", SchemaNodeKind::Schema),
                node("inventory", SchemaNodeKind::Schema),
            ],
            relations: vec![
                relation("public", "products", SchemaNodeKind::Table),
                relation("inventory", "products", SchemaNodeKind::Table),
            ],
            columns: vec![
                column("public.products", "id"),
                column("inventory.products", "sku"),
            ],
            ..Catalog::default()
        });

        let columns: Vec<_> = nodes
            .iter()
            .map(|schema| schema.children[0].children[0].id.as_str())
            .collect();
        assert_eq!(columns, ["public.products.id", "inventory.products.sku"]);
    }
}
