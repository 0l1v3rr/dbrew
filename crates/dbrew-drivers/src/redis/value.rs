//! The content of a key, one page at a time, by its type.

use std::collections::HashSet;

use dbrew_core::{DataKind, KeyContent, KeyKind, QueryColumn};
use redis::aio::MultiplexedConnection;
use redis::{FromRedisValue, cmd};

use super::text::{cut_text, value_text};
use super::{cursor_number, next_scan};
use crate::DriverError;

const ROWS_PER_PAGE: usize = 500;
/// The most that is shown of a string or a JSON document.
const TEXT_BYTES: usize = 1024 * 1024;

type Pair = (Vec<u8>, Vec<u8>);
type Row = Vec<Option<String>>;

struct Rows {
    columns: Vec<QueryColumn>,
    rows: Vec<Row>,
    cursor: Option<String>,
}

pub(super) async fn content(
    connection: &mut MultiplexedConnection,
    key: &[u8],
    kind: KeyKind,
    cursor: Option<&str>,
) -> Result<KeyContent, DriverError> {
    let (rows, count) = match kind {
        KeyKind::String => return string(connection, key).await,
        KeyKind::Json => return json(connection, key).await,
        KeyKind::Other => return Ok(KeyContent::Unsupported),
        KeyKind::List => (list(connection, key, cursor).await?, "LLEN"),
        KeyKind::Set => (set(connection, key, cursor).await?, "SCARD"),
        KeyKind::Hash => (hash(connection, key, cursor).await?, "HLEN"),
        KeyKind::SortedSet => (sorted_set(connection, key, cursor).await?, "ZCARD"),
        KeyKind::Stream => (stream(connection, key, cursor).await?, "XLEN"),
    };
    Ok(KeyContent::Rows {
        columns: rows.columns,
        rows: rows.rows,
        total: cmd(count).arg(key).query_async(connection).await?,
        cursor: rows.cursor,
    })
}

async fn string(
    connection: &mut MultiplexedConnection,
    key: &[u8],
) -> Result<KeyContent, DriverError> {
    let (length, bytes): (usize, Vec<u8>) = redis::pipe()
        .cmd("STRLEN")
        .arg(key)
        .cmd("GETRANGE")
        .arg(key)
        .arg(0)
        .arg(TEXT_BYTES - 1)
        .query_async(connection)
        .await?;
    Ok(text(bytes, length))
}

async fn json(
    connection: &mut MultiplexedConnection,
    key: &[u8],
) -> Result<KeyContent, DriverError> {
    let mut bytes = json_text(connection, key).await?;
    let length = bytes.len();
    bytes.truncate(TEXT_BYTES);
    Ok(text(bytes, length))
}

/// A JSON document, formatted by the server: reading it as JSON here would round large numbers.
pub(super) async fn json_text(
    connection: &mut MultiplexedConnection,
    key: &[u8],
) -> Result<Vec<u8>, DriverError> {
    Ok(cmd("JSON.GET")
        .arg(key)
        .arg(&["INDENT", "  ", "NEWLINE", "\n", "SPACE", " "])
        .query_async(connection)
        .await?)
}

fn text(bytes: Vec<u8>, length: usize) -> KeyContent {
    let truncated = bytes.len() < length;
    let binary =
        std::str::from_utf8(&bytes).is_err_and(|error| !truncated || error.error_len().is_some());
    KeyContent::Text {
        text: if truncated {
            cut_text(bytes)
        } else {
            value_text(bytes)
        },
        length: length as f64,
        truncated,
        binary,
    }
}

async fn list(
    connection: &mut MultiplexedConnection,
    key: &[u8],
    cursor: Option<&str>,
) -> Result<Rows, DriverError> {
    let start = offset(cursor)?;
    let values: Vec<Vec<u8>> = range(connection, "LRANGE", key, start, false).await?;
    Ok(Rows {
        columns: vec![
            column("Index", "integer", DataKind::Number),
            column("Value", "string", DataKind::Text),
        ],
        cursor: next_offset(start, values.len()),
        rows: values
            .into_iter()
            .enumerate()
            .map(|(index, value)| vec![Some((start + index).to_string()), Some(value_text(value))])
            .collect(),
    })
}

async fn sorted_set(
    connection: &mut MultiplexedConnection,
    key: &[u8],
    cursor: Option<&str>,
) -> Result<Rows, DriverError> {
    let start = offset(cursor)?;
    let members: Vec<Pair> = range(connection, "ZRANGE", key, start, true).await?;
    Ok(Rows {
        columns: vec![
            column("Member", "string", DataKind::Text),
            column("Score", "double", DataKind::Number),
        ],
        cursor: next_offset(start, members.len()),
        rows: members
            .into_iter()
            .map(|(member, score)| vec![Some(value_text(member)), Some(value_text(score))])
            .collect(),
    })
}

async fn set(
    connection: &mut MultiplexedConnection,
    key: &[u8],
    cursor: Option<&str>,
) -> Result<Rows, DriverError> {
    let (members, cursor) = scan::<Vec<u8>>(connection, "SSCAN", key, cursor).await?;
    let mut seen = HashSet::new();
    Ok(Rows {
        columns: vec![column("Member", "string", DataKind::Text)],
        rows: members
            .into_iter()
            .filter(|member| seen.insert(member.clone()))
            .map(|member| vec![Some(value_text(member))])
            .collect(),
        cursor,
    })
}

async fn hash(
    connection: &mut MultiplexedConnection,
    key: &[u8],
    cursor: Option<&str>,
) -> Result<Rows, DriverError> {
    let (mut fields, cursor) = scan::<Pair>(connection, "HSCAN", key, cursor).await?;
    let mut seen = HashSet::new();
    fields.retain(|(field, _)| seen.insert(field.clone()));
    let ttls = field_ttls(connection, key, &fields).await;
    Ok(Rows {
        columns: vec![
            column("Field", "string", DataKind::Text),
            column("Value", "string", DataKind::Text),
            column("TTL", "seconds", DataKind::Number),
        ],
        rows: fields
            .into_iter()
            .enumerate()
            .map(|(index, (field, value))| {
                let ttl = ttls.get(index).filter(|ttl| **ttl >= 0);
                vec![
                    Some(value_text(field)),
                    Some(value_text(value)),
                    ttl.map(i64::to_string),
                ]
            })
            .collect(),
        cursor,
    })
}

/// The seconds each field has left. Servers before Redis 7.4 do not know the command, and there
/// no field can expire.
async fn field_ttls(
    connection: &mut MultiplexedConnection,
    key: &[u8],
    fields: &[Pair],
) -> Vec<i64> {
    if fields.is_empty() {
        return Vec::new();
    }
    let mut command = cmd("HTTL");
    command.arg(key).arg("FIELDS").arg(fields.len());
    for (field, _) in fields {
        command.arg(field);
    }
    command.query_async(connection).await.unwrap_or_default()
}

/// The newest entries first.
async fn stream(
    connection: &mut MultiplexedConnection,
    key: &[u8],
    cursor: Option<&str>,
) -> Result<Rows, DriverError> {
    let newest = cursor.map_or_else(|| "+".to_owned(), |id| format!("({id}"));
    let entries: Vec<(String, Vec<Pair>)> = cmd("XREVRANGE")
        .arg(key)
        .arg(newest)
        .arg("-")
        .arg("COUNT")
        .arg(ROWS_PER_PAGE)
        .query_async(connection)
        .await?;
    Ok(Rows {
        columns: vec![
            column("ID", "id", DataKind::Text),
            column("Fields", "json", DataKind::Json),
        ],
        cursor: entries
            .last()
            .filter(|_| entries.len() == ROWS_PER_PAGE)
            .map(|(id, _)| id.clone()),
        rows: entries
            .into_iter()
            .map(|(id, fields)| vec![Some(id), Some(json_object(fields))])
            .collect(),
    })
}

/// Written by hand because an entry may have the same field twice, which a map would lose.
fn json_object(fields: Vec<Pair>) -> String {
    let members: Vec<String> = fields
        .into_iter()
        .map(|(field, value)| {
            let quote = |bytes| serde_json::Value::String(value_text(bytes)).to_string();
            format!("{}: {}", quote(field), quote(value))
        })
        .collect();
    format!("{{{}}}", members.join(", "))
}

async fn range<T: FromRedisValue>(
    connection: &mut MultiplexedConnection,
    command: &'static str,
    key: &[u8],
    start: usize,
    scores: bool,
) -> Result<Vec<T>, DriverError> {
    let mut command = cmd(command);
    command.arg(key).arg(start).arg(start + ROWS_PER_PAGE - 1);
    if scores {
        command.arg("WITHSCORES");
    }
    Ok(command.query_async(connection).await?)
}

/// Scans until there is a page of entries. A small collection comes whole, whatever the count.
async fn scan<T: FromRedisValue>(
    connection: &mut MultiplexedConnection,
    command: &'static str,
    key: &[u8],
    cursor: Option<&str>,
) -> Result<(Vec<T>, Option<String>), DriverError> {
    let mut cursor = cursor_number(cursor)?;
    let mut entries = Vec::new();
    loop {
        let (next, found): (u64, Vec<T>) = cmd(command)
            .arg(key)
            .arg(cursor)
            .arg("COUNT")
            .arg(ROWS_PER_PAGE)
            .query_async(connection)
            .await?;
        entries.extend(found);
        cursor = next;
        if cursor == 0 || entries.len() >= ROWS_PER_PAGE {
            return Ok((entries, next_scan(cursor)));
        }
    }
}

fn offset(cursor: Option<&str>) -> Result<usize, DriverError> {
    usize::try_from(cursor_number(cursor)?).map_err(|_| super::INVALID_CURSOR)
}

fn next_offset(start: usize, found: usize) -> Option<String> {
    (found == ROWS_PER_PAGE).then(|| (start + found).to_string())
}

fn column(name: &str, data_type: &str, kind: DataKind) -> QueryColumn {
    QueryColumn {
        name: name.to_owned(),
        data_type: data_type.to_owned(),
        kind,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_a_stream_field_that_is_there_twice() {
        let pair = |field: &str, value: &str| (field.into(), value.into());

        let text = json_object(vec![pair("tag", "a"), pair("tag", "say \"b\"")]);

        assert_eq!(text, r#"{"tag": "a", "tag": "say \"b\""}"#);
    }

    #[test]
    fn says_when_only_the_start_of_a_text_was_read() {
        assert_eq!(
            text(b"abc".to_vec(), 5),
            KeyContent::Text {
                text: "abc".to_owned(),
                length: 5.0,
                truncated: true,
                binary: false
            }
        );
    }
}
