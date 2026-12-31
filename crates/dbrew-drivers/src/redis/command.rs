//! Commands as the user or an AI client writes them, one per line, and their replies as rows
//! (D-058).

use dbrew_core::{DataKind, QueryColumn, QueryResult};
use redis::aio::MultiplexedConnection;
use redis::{Cmd, ErrorKind, Value};
use serde_json::{Map, Number, Value as Json};

use super::text::value_text;
use crate::DriverError;

const NO_COMMAND: DriverError = DriverError::InvalidFilter("there is no command to run");
const OPEN_QUOTE: DriverError = DriverError::InvalidFilter(
    "a quote is not closed, or text follows it without a space: check the quotes",
);

/// These never end with a reply: the server keeps sending.
const ENDLESS: [&str; 6] = [
    "MONITOR",
    "PSUBSCRIBE",
    "PSYNC",
    "SSUBSCRIBE",
    "SUBSCRIBE",
    "SYNC",
];

pub(super) struct Command {
    /// The name in upper case.
    name: String,
    arguments: Vec<Vec<u8>>,
}

/// The commands of a text, one per line, quoted as in `redis-cli`: `"..."` knows `\n`, `\xff` and
/// the like, `'...'` only `\'`. A quoted text may go over several lines. A line that starts with
/// `#` is a comment.
pub(super) fn parse(text: &str) -> Result<Vec<Command>, DriverError> {
    let mut commands = Vec::new();
    let mut words: Vec<Vec<u8>> = Vec::new();
    let mut rest = text.as_bytes();
    loop {
        let blank = rest
            .iter()
            .take_while(|byte| byte.is_ascii_whitespace() && **byte != b'\n')
            .count();
        rest = &rest[blank..];
        match rest.first() {
            None | Some(b'\n') => {
                if !words.is_empty() {
                    commands.push(Command::new(std::mem::take(&mut words)));
                }
                if rest.is_empty() {
                    break;
                }
                rest = &rest[1..];
            }
            Some(b'#') if words.is_empty() => {
                let line = rest.iter().take_while(|byte| **byte != b'\n').count();
                rest = &rest[line..];
            }
            Some(_) => {
                let (word, after) = word(rest)?;
                words.push(word);
                rest = after;
            }
        }
    }
    if commands.is_empty() {
        return Err(NO_COMMAND);
    }
    Ok(commands)
}

fn word(text: &[u8]) -> Result<(Vec<u8>, &[u8]), DriverError> {
    let mut word = Vec::new();
    let mut rest = text;
    while let Some((&byte, after)) = rest.split_first() {
        match byte {
            b'"' | b'\'' => {
                rest = quoted(after, byte, &mut word)?;
                if rest.first().is_some_and(|next| !next.is_ascii_whitespace()) {
                    return Err(OPEN_QUOTE);
                }
                return Ok((word, rest));
            }
            byte if byte.is_ascii_whitespace() => break,
            byte => {
                word.push(byte);
                rest = after;
            }
        }
    }
    Ok((word, rest))
}

/// Reads up to the closing quote and gives back what follows it.
fn quoted<'a>(text: &'a [u8], quote: u8, word: &mut Vec<u8>) -> Result<&'a [u8], DriverError> {
    let mut rest = text;
    loop {
        rest = match (rest, quote) {
            ([], _) => return Err(OPEN_QUOTE),
            ([first, after @ ..], _) if *first == quote => return Ok(after),
            ([b'\\', b'\'', after @ ..], b'\'') => {
                word.push(b'\'');
                after
            }
            ([b'\\', b'x', high, low, after @ ..], b'"')
                if high.is_ascii_hexdigit() && low.is_ascii_hexdigit() =>
            {
                word.push(hex(*high) << 4 | hex(*low));
                after
            }
            ([b'\\', escaped, after @ ..], b'"') => {
                word.push(match escaped {
                    b'n' => b'\n',
                    b'r' => b'\r',
                    b't' => b'\t',
                    b'b' => 0x08,
                    b'a' => 0x07,
                    other => *other,
                });
                after
            }
            ([byte, after @ ..], _) => {
                word.push(*byte);
                after
            }
        };
    }
}

fn hex(digit: u8) -> u8 {
    match digit {
        b'0'..=b'9' => digit - b'0',
        b'a'..=b'f' => digit - b'a' + 10,
        _ => digit - b'A' + 10,
    }
}

impl Command {
    fn new(words: Vec<Vec<u8>>) -> Self {
        let mut words = words.into_iter();
        let name = words.next().unwrap_or_default();
        Self {
            name: value_text(name).to_uppercase(),
            arguments: words.collect(),
        }
    }

    #[cfg(test)]
    pub(super) fn into_words(self) -> Vec<Vec<u8>> {
        std::iter::once(self.name.into_bytes())
            .chain(self.arguments)
            .collect()
    }

    /// Refuses a command that would never give a reply.
    pub(super) fn check_ends(&self) -> Result<(), DriverError> {
        if ENDLESS.contains(&self.name.as_str()) {
            return Err(DriverError::Database(format!(
                "{} does not end, so DBrew cannot run it",
                self.name
            )));
        }
        Ok(())
    }

    /// Refuses a command unless the server itself says that it only reads. One that can hold up
    /// the server for everybody is refused too: nothing could stop it.
    pub(super) async fn check_reads(
        &self,
        connection: &mut MultiplexedConnection,
    ) -> Result<(), DriverError> {
        if self.name == "INFO" {
            return Ok(());
        }
        let facts = self.facts(connection).await?;
        let has = |list: &[String], entry: &str| list.iter().any(|item| item == entry);
        if !has(&facts.flags, "readonly") {
            return Err(DriverError::Database(format!(
                "{} is not a command that only reads",
                self.name
            )));
        }
        if has(&facts.categories, "@dangerous") || has(&facts.categories, "@scripting") {
            return Err(DriverError::Database(format!(
                "{} can hold up the server for everybody, so it is not allowed here. To list \
                 keys, use SCAN",
                self.name
            )));
        }
        Ok(())
    }

    /// What the server says about the command. `MEMORY USAGE` and `MEMORY PURGE` are different
    /// ones; servers before Redis 7 know only `MEMORY`.
    async fn facts(&self, connection: &mut MultiplexedConnection) -> Result<Facts, DriverError> {
        let mut ask = redis::cmd("COMMAND");
        ask.arg("INFO");
        if let Some(argument) = self.arguments.first() {
            ask.arg([self.name.as_bytes(), b"|", argument].concat());
        }
        ask.arg(&self.name);
        let answers: Vec<Option<Vec<Value>>> = ask.query_async(connection).await?;
        let known = answers
            .into_iter()
            .flatten()
            .find(|facts| !facts.is_empty());
        let Some(facts) = known else {
            return Err(DriverError::Database(format!(
                "the server does not know the command {}",
                self.name
            )));
        };
        let list = |index: usize| -> Vec<String> {
            facts
                .get(index)
                .and_then(|list| redis::from_redis_value_ref(list).ok())
                .unwrap_or_default()
        };
        Ok(Facts {
            flags: list(2),
            categories: list(6),
        })
    }

    pub(super) async fn run(
        &self,
        connection: &mut MultiplexedConnection,
    ) -> Result<Value, DriverError> {
        let mut command = Cmd::new();
        command.arg(&self.name).arg(&self.arguments);
        command.query_async(connection).await.map_err(|error| {
            let error: redis::RedisError = error;
            if error.kind() == ErrorKind::Io {
                DriverError::Database("the server closed the connection".to_owned())
            } else {
                error.into()
            }
        })
    }
}

struct Facts {
    flags: Vec<String>,
    categories: Vec<String>,
}

/// A reply as rows: a map has a row for every field, a list one for every entry, anything else is
/// one row. What is nested deeper is JSON.
pub(super) fn result(reply: Value) -> QueryResult {
    let (names, mut rows): (Vec<String>, Vec<Vec<Value>>) = match reply {
        Value::Map(fields) => (
            vec!["Field".to_owned(), "Value".to_owned()],
            fields
                .into_iter()
                .map(|(field, value)| vec![field, value])
                .collect(),
        ),
        Value::Array(entries) | Value::Set(entries) => match table_width(&entries) {
            Some(width) => (
                (1..=width).map(|column| column.to_string()).collect(),
                entries.into_iter().map(entries_of).collect(),
            ),
            None => (
                vec!["Value".to_owned()],
                entries.into_iter().map(|entry| vec![entry]).collect(),
            ),
        },
        reply => (vec!["Reply".to_owned()], vec![vec![reply]]),
    };
    let truncated = rows.len() > QueryResult::MAX_ROWS;
    rows.truncate(QueryResult::MAX_ROWS);
    let columns = names
        .into_iter()
        .enumerate()
        .map(|(index, name)| {
            let kind = column_kind(rows.iter().filter_map(|row| row.get(index)));
            QueryColumn {
                name,
                data_type: String::new(),
                kind,
            }
        })
        .collect();
    QueryResult {
        columns,
        rows: rows
            .into_iter()
            .map(|row| row.into_iter().map(cell).collect())
            .collect(),
        truncated,
        rows_affected: 0,
    }
}

/// A list of lists of one length is a table, for example members with their scores.
fn table_width(entries: &[Value]) -> Option<usize> {
    let width = |entry: &Value| match entry {
        Value::Array(cells) => Some(cells.len()),
        _ => None,
    };
    let first = width(entries.first()?)?;
    (first > 0 && entries.iter().all(|entry| width(entry) == Some(first))).then_some(first)
}

fn entries_of(entry: Value) -> Vec<Value> {
    match entry {
        Value::Array(cells) => cells,
        other => vec![other],
    }
}

fn column_kind<'a>(values: impl Iterator<Item = &'a Value>) -> DataKind {
    let mut kind = None;
    for value in values {
        let next = match value {
            Value::Nil => continue,
            Value::Int(_) | Value::Double(_) => DataKind::Number,
            Value::Array(_) | Value::Set(_) | Value::Map(_) => DataKind::Json,
            _ => DataKind::Text,
        };
        match kind {
            None => kind = Some(next),
            Some(kind) if kind != next => return DataKind::Text,
            Some(_) => {}
        }
    }
    kind.unwrap_or(DataKind::Text)
}

fn cell(value: Value) -> Option<String> {
    match value {
        Value::Nil => None,
        Value::Array(_) | Value::Set(_) | Value::Map(_) => Some(json(value).to_string()),
        value => Some(scalar(value)),
    }
}

fn scalar(value: Value) -> String {
    match value {
        Value::BulkString(bytes) => value_text(bytes),
        Value::Int(number) => number.to_string(),
        Value::Double(number) => number.to_string(),
        Value::Boolean(value) => value.to_string(),
        Value::Okay => "OK".to_owned(),
        Value::SimpleString(text) | Value::VerbatimString { text, .. } => text,
        Value::BigNumber(digits) => value_text(digits),
        Value::ServerError(error) => DriverError::from(redis::RedisError::from(error)).to_string(),
        other => format!("{other:?}"),
    }
}

fn json(value: Value) -> Json {
    match value {
        Value::Nil => Json::Null,
        Value::Int(number) => Json::Number(number.into()),
        Value::Double(number) => {
            Number::from_f64(number).map_or_else(|| Json::String(number.to_string()), Json::Number)
        }
        Value::Boolean(value) => Json::Bool(value),
        Value::Array(entries) | Value::Set(entries) => {
            Json::Array(entries.into_iter().map(json).collect())
        }
        Value::Map(fields) => Json::Object(
            fields
                .into_iter()
                .map(|(field, value)| (scalar(field), json(value)))
                .collect::<Map<_, _>>(),
        ),
        value => Json::String(scalar(value)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(text: &str) -> Vec<Vec<String>> {
        parse(text)
            .unwrap()
            .into_iter()
            .map(|command| {
                std::iter::once(command.name)
                    .chain(command.arguments.into_iter().map(value_text))
                    .collect()
            })
            .collect()
    }

    fn bulk(text: &str) -> Value {
        Value::BulkString(text.into())
    }

    fn names(result: &QueryResult) -> Vec<&str> {
        result
            .columns
            .iter()
            .map(|column| column.name.as_str())
            .collect()
    }

    #[test]
    fn reads_one_command_per_line_and_skips_comments() {
        assert_eq!(
            words("get shop:tags\r\n\n# a note\n  SCAN 0  MATCH a#b\n"),
            [vec!["GET", "shop:tags"], vec!["SCAN", "0", "MATCH", "a#b"]]
        );
    }

    #[test]
    fn reads_quotes_as_redis_cli_does() {
        let cases: [(&str, &[u8]); 7] = [
            (r#"GET "a b""#, b"a b"),
            (r#"GET "\x00\xffz\n\"\\""#, b"\x00\xffz\n\"\\"),
            (r"GET 'a \n b'", b"a \\n b"),
            (r"GET 'it\'s'", b"it's"),
            (r#"GET """#, b""),
            ("GET '{\n  \"a\": 1\n}'", b"{\n  \"a\": 1\n}"),
            ("GET a\\b", b"a\\b"),
        ];
        for (text, expected) in cases {
            let commands = parse(text).unwrap();
            assert_eq!(commands[0].arguments, [expected], "{text}");
        }
    }

    #[test]
    fn refuses_broken_quotes_and_an_empty_text() {
        for text in ["GET \"a", "GET 'a'b", "GET \"a\"\"b\""] {
            assert_eq!(parse(text).err(), Some(OPEN_QUOTE), "{text}");
        }
        assert_eq!(parse(" \n# only a note").err(), Some(NO_COMMAND));
    }

    #[test]
    fn shows_a_map_with_its_fields_and_a_list_with_its_entries() {
        let map = result(Value::Map(vec![(bulk("name"), bulk("Ada"))]));
        let list = result(Value::Array(vec![Value::Int(1), Value::Nil]));

        assert_eq!(names(&map), ["Field", "Value"]);
        assert_eq!(
            map.rows,
            [[Some("name".to_owned()), Some("Ada".to_owned())]]
        );
        assert_eq!(names(&list), ["Value"]);
        assert_eq!(list.rows, [[Some("1".to_owned())], [None]]);
        assert_eq!(list.columns[0].kind, DataKind::Number);
    }

    #[test]
    fn shows_lists_of_one_length_as_a_table_and_the_rest_as_json() {
        let scores = result(Value::Array(vec![
            Value::Array(vec![bulk("ada"), Value::Double(1.5)]),
            Value::Array(vec![bulk("bob"), Value::Double(3.0)]),
        ]));
        let scan = result(Value::Array(vec![
            bulk("17"),
            Value::Array(vec![bulk("a"), bulk("b")]),
        ]));

        assert_eq!(names(&scores), ["1", "2"]);
        assert_eq!(
            scores.rows[0],
            [Some("ada".to_owned()), Some("1.5".to_owned())]
        );
        assert_eq!(
            scan.rows,
            [[Some("17".to_owned())], [Some(r#"["a","b"]"#.to_owned())]]
        );
    }

    #[test]
    fn keeps_no_more_rows_than_a_result_may_have() {
        let entries = vec![Value::Int(1); QueryResult::MAX_ROWS + 1];

        let cut = result(Value::Array(entries));

        assert!(cut.truncated);
        assert_eq!(cut.rows.len(), QueryResult::MAX_ROWS);
    }
}
