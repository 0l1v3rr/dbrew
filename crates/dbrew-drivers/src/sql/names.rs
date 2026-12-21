/// A name between `mark`s, with every `mark` inside doubled, so the engine reads it whatever it
/// contains.
pub(crate) fn quote(name: &str, mark: char) -> String {
    let doubled = format!("{mark}{mark}");
    format!("{mark}{}{mark}", name.replace(mark, &doubled))
}

/// The schema and the name of a table from the id of its node: two quoted names with a dot
/// between them.
pub(crate) fn split_table_id(id: &str, mark: char) -> Option<(String, String)> {
    let (schema, rest) = unquote(id, mark)?;
    let (table, rest) = unquote(rest.strip_prefix('.')?, mark)?;
    rest.is_empty().then_some((schema, table))
}

fn unquote(text: &str, mark: char) -> Option<(String, &str)> {
    let mut rest = text.strip_prefix(mark)?;
    let mut name = String::new();
    loop {
        let end = rest.find(mark)?;
        name.push_str(&rest[..end]);
        rest = &rest[end + mark.len_utf8()..];
        match rest.strip_prefix(mark) {
            Some(after) => {
                name.push(mark);
                rest = after;
            }
            None => return Some((name, rest)),
        }
    }
}
