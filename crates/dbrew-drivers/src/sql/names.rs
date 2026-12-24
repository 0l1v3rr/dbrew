/// A name between `mark`s, with every `mark` inside doubled, so the engine reads it whatever it
/// contains.
pub(crate) fn quote(name: &str, mark: char) -> String {
    let doubled = format!("{mark}{mark}");
    format!("{mark}{}{mark}", name.replace(mark, &doubled))
}

/// The schema and the name of a table from the id of its node: two quoted names with a dot
/// between them.
pub(crate) fn split_table_id(id: &str, mark: char) -> Option<(String, String)> {
    let (schema, rest) = take_quoted(id, mark)?;
    let (table, rest) = take_quoted(rest.strip_prefix('.')?, mark)?;
    rest.is_empty().then_some((schema, table))
}

/// The name of a schema from the id of its node: one quoted name.
pub(crate) fn unquote(id: &str, mark: char) -> Option<String> {
    let (name, rest) = take_quoted(id, mark)?;
    rest.is_empty().then_some(name)
}

pub(crate) fn take_quoted(text: &str, mark: char) -> Option<(String, &str)> {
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
