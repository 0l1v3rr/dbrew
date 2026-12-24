use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use std::{fs, io};

use base64::Engine as _;
use base64::engine::general_purpose::STANDARD;
use dbrew_core::{McpDrawing, SchemaNode, SchemaNodeKind};

use crate::schema_text::is_named;
use crate::tools::{McpError, count};

/// The newest images are kept, so the folder does not grow forever.
const KEPT_IMAGES: usize = 20;

/// The schema tree with only its tables: all of them, or the ones asked for.
pub(crate) fn pick_tables(
    schema: Vec<SchemaNode>,
    only: Option<&[String]>,
) -> Result<Vec<SchemaNode>, McpError> {
    let names = only.unwrap_or_default();
    if let Some(unknown) = names.iter().find(|name| !has_table(&schema, name)) {
        return Err(McpError::UnknownTable(unknown.clone()));
    }
    let picked = keep_tables(schema, &|table| {
        only.is_none() || names.iter().any(|name| is_named(table, name))
    });
    if picked.is_empty() {
        return Err(McpError::NothingToDraw);
    }
    Ok(picked)
}

fn has_table(nodes: &[SchemaNode], name: &str) -> bool {
    nodes.iter().any(|node| match node.kind {
        SchemaNodeKind::Table => is_named(node, name),
        _ => has_table(&node.children, name),
    })
}

fn keep_tables(nodes: Vec<SchemaNode>, wanted: &impl Fn(&SchemaNode) -> bool) -> Vec<SchemaNode> {
    nodes
        .into_iter()
        .filter_map(|mut node| match node.kind {
            SchemaNodeKind::Table => wanted(&node).then_some(node),
            _ => {
                node.children = keep_tables(node.children, wanted);
                (!node.children.is_empty()).then_some(node)
            }
        })
        .collect()
}

pub(crate) fn count_tables(nodes: &[SchemaNode]) -> usize {
    nodes
        .iter()
        .map(|node| match node.kind {
            SchemaNodeKind::Table => 1,
            _ => count_tables(&node.children),
        })
        .sum()
}

pub(crate) fn diagram_text(
    connection: &str,
    drawing: &McpDrawing,
    total: usize,
    file: &Path,
) -> String {
    let drawn = usize::try_from(drawing.tables).unwrap_or(total);
    let mut text = format!(
        "Diagram of {connection}: {}",
        count(drawn, "table", "tables")
    );
    if drawn < total {
        text.push_str(&format!(
            " of {total}. The user hid the others in their own diagram of this connection"
        ));
    }
    text.push_str(". ");
    if !drawing.readable {
        text.push_str(
            "The text in the image you got is small: pass `tables` or `keys_only` for a readable picture. ",
        );
    }
    text.push_str(&format!(
        "Full size: {}\nThe user may not see the image you got: show or give them this file.",
        file.display()
    ));
    text
}

/// Writes the image into the folder and deletes the oldest ones there.
pub(crate) fn save_image(
    folder: &Path,
    connection: &str,
    drawing: &McpDrawing,
) -> io::Result<PathBuf> {
    let image = STANDARD.decode(&drawing.image).map_err(io::Error::other)?;
    fs::create_dir_all(folder)?;
    let created = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(io::Error::other)?
        .as_millis();
    let path = folder.join(format!("{created}-{}.png", file_name(connection)));
    fs::write(&path, image)?;
    delete_old_images(folder)?;
    Ok(path)
}

fn file_name(connection: &str) -> String {
    let name: String = connection
        .chars()
        .take(60)
        .map(|char| if char.is_alphanumeric() { char } else { '-' })
        .collect();
    name.trim_matches('-').to_lowercase()
}

/// The names start with the time, so the order of the names is the order of the images.
fn delete_old_images(folder: &Path) -> io::Result<()> {
    let mut images: Vec<PathBuf> = fs::read_dir(folder)?
        .filter_map(|entry| Some(entry.ok()?.path()))
        .filter(|path| path.extension().is_some_and(|extension| extension == "png"))
        .collect();
    images.sort_unstable();
    let old = images.len().saturating_sub(KEPT_IMAGES);
    for image in &images[..old] {
        fs::remove_file(image)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn node(id: &str, kind: SchemaNodeKind, children: Vec<SchemaNode>) -> SchemaNode {
        SchemaNode {
            id: id.to_owned(),
            label: id.rsplit('.').next().unwrap_or(id).to_owned(),
            kind,
            detail: None,
            children,
        }
    }

    fn schema() -> Vec<SchemaNode> {
        vec![
            node(
                "public",
                SchemaNodeKind::Schema,
                vec![
                    node("public.orders", SchemaNodeKind::Table, vec![]),
                    node("public.customers", SchemaNodeKind::Table, vec![]),
                    node(
                        "public/views",
                        SchemaNodeKind::Folder,
                        vec![node("public.sales", SchemaNodeKind::View, vec![])],
                    ),
                ],
            ),
            node(
                "audit",
                SchemaNodeKind::Schema,
                vec![node("audit.log", SchemaNodeKind::Table, vec![])],
            ),
        ]
    }

    fn table_ids(nodes: &[SchemaNode]) -> Vec<&str> {
        nodes
            .iter()
            .flat_map(|node| match node.kind {
                SchemaNodeKind::Table => vec![node.id.as_str()],
                _ => table_ids(&node.children),
            })
            .collect()
    }

    fn drawing() -> McpDrawing {
        McpDrawing {
            image: "cG5n".to_owned(),
            preview: "cG5n".to_owned(),
            readable: true,
            tables: 2,
        }
    }

    #[test]
    fn takes_every_table_but_no_view() {
        let picked = pick_tables(schema(), None).unwrap();

        assert_eq!(
            table_ids(&picked),
            ["public.orders", "public.customers", "audit.log"]
        );
        assert_eq!(picked[0].children.len(), 2);
    }

    #[test]
    fn takes_only_the_tables_asked_for_by_name_or_id() {
        let only = ["Orders".to_owned(), "audit.log".to_owned()];

        let picked = pick_tables(schema(), Some(&only)).unwrap();

        assert_eq!(table_ids(&picked), ["public.orders", "audit.log"]);
    }

    #[test]
    fn names_a_table_that_does_not_exist() {
        let only = ["orders".to_owned(), "sales".to_owned()];

        let error = pick_tables(schema(), Some(&only)).unwrap_err();

        assert!(matches!(error, McpError::UnknownTable(name) if name == "sales"));
    }

    #[test]
    fn has_nothing_to_draw_without_tables() {
        assert!(matches!(
            pick_tables(Vec::new(), None),
            Err(McpError::NothingToDraw)
        ));
    }

    #[test]
    fn saves_the_image_under_a_name_that_is_safe_for_a_file() {
        let folder = tempfile::tempdir().unwrap();

        let path = save_image(folder.path(), "../Shop / Dev", &drawing()).unwrap();

        let name = path.file_name().unwrap().to_str().unwrap();
        assert_eq!(path.parent(), Some(folder.path()));
        assert!(name.ends_with("-shop---dev.png"), "{name}");
        assert_eq!(fs::read(&path).unwrap(), b"png");
    }

    #[test]
    fn deletes_the_oldest_images_and_nothing_else() {
        let folder = tempfile::tempdir().unwrap();
        for index in 0..KEPT_IMAGES {
            fs::write(folder.path().join(format!("{index:013}-shop.png")), b"old").unwrap();
        }
        fs::write(folder.path().join("0-notes.txt"), b"mine").unwrap();

        let path = save_image(folder.path(), "Shop", &drawing()).unwrap();

        let exists = |name: &str| folder.path().join(name).exists();
        assert_eq!(
            (
                path.exists(),
                exists("0000000000000-shop.png"),
                exists("0000000000001-shop.png"),
                exists("0-notes.txt")
            ),
            (true, false, true, true)
        );
    }

    #[test]
    fn says_where_the_file_is_and_what_is_missing() {
        let file = Path::new("/tmp/shop.png");

        let all = diagram_text("Shop", &drawing(), 2, file);
        let some = diagram_text("Shop", &drawing(), 3, file);
        let small = McpDrawing {
            readable: false,
            ..drawing()
        };
        let small = diagram_text("Shop", &small, 2, file);

        assert!(all.starts_with("Diagram of Shop: 2 tables. Full size: /tmp/shop.png\n"));
        assert!(some.starts_with("Diagram of Shop: 2 tables of 3. The user hid"));
        assert!(small.contains("pass `tables` or `keys_only`"));
    }
}
