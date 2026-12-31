//! Changes to keys (D-059). A change becomes commands only after the server confirmed that it still
//! has what the user saw, and they run together while Redis watches the key.

use std::collections::HashMap;

use dbrew_core::{EntryChange, KeyChange, KeyKind};
use redis::aio::MultiplexedConnection;
use redis::{Cmd, FromRedisValue, RedisResult, Value, cmd, pipe};
use serde::de::IgnoredAny;

use super::text::{quote, unescape, value_text};
use super::{kind, value};
use crate::DriverError;

const CHANGED: DriverError = DriverError::InvalidChange(
    "the key was changed in the meantime, so nothing was saved: reload it",
);
const NOT_TEXT: DriverError =
    DriverError::InvalidChange("this value is not text, so it cannot be edited here");
const NOT_EDITABLE: DriverError =
    DriverError::InvalidChange("this type of key cannot be changed like that");
/// Redis removes list entries only by their value, so the ones to remove get this one first.
const REMOVED: &str = "dbrew:removed";

type Bytes = Vec<u8>;

/// One command, as its words.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Words(Vec<Bytes>);

impl Words {
    fn new(name: &str) -> Self {
        Self(vec![name.into()])
    }

    fn word(mut self, word: impl Into<Bytes>) -> Self {
        self.0.push(word.into());
        self
    }

    fn words(mut self, words: impl IntoIterator<Item = Bytes>) -> Self {
        self.0.extend(words);
        self
    }
}

/// The commands as the user reads them. `command::parse` reads them back.
pub(super) fn to_text(commands: &[Words]) -> String {
    let lines: Vec<String> = commands
        .iter()
        .map(|command| {
            let words: Vec<String> = command.0.iter().map(|word| quote(word)).collect();
            words.join(" ")
        })
        .collect();
    lines.join("\n")
}

/// The key of a change, watched until the commands run.
pub(super) fn watched(change: &KeyChange) -> Vec<Bytes> {
    match change {
        KeyChange::Create { key, .. }
        | KeyChange::SetText { key, .. }
        | KeyChange::SetEntries { key, .. }
        | KeyChange::Expire { key, .. }
        | KeyChange::Delete { key } => vec![name(key)],
        KeyChange::Rename { key, to } => vec![name(key), name(to)],
    }
}

/// Runs the commands together. Nothing runs when a watched key has changed or the server refuses
/// to take one of them.
pub(super) async fn run(
    connection: &mut MultiplexedConnection,
    commands: &[Words],
) -> Result<(), DriverError> {
    let mut together = pipe();
    together.ignore_errors().cmd("MULTI");
    for command in commands {
        let mut queued = Cmd::new();
        queued.arg(&command.0);
        together.add_command(queued);
    }
    together.cmd("EXEC");
    let mut replies: Vec<RedisResult<Value>> = together.query_async(connection).await?;
    let done = replies.pop();
    for queued in replies {
        queued?;
    }
    match done {
        Some(Ok(Value::Array(replies))) => {
            for reply in replies {
                if let Err(error) = reply.extract_error() {
                    return Err(DriverError::Database(format!(
                        "{} (other commands of this change may have run: reload the key)",
                        DriverError::from(error)
                    )));
                }
            }
            Ok(())
        }
        Some(Err(error)) => Err(error.into()),
        _ => Err(CHANGED),
    }
}

/// The name of a key as the user sees or types it. A backslash that starts no escape is one.
fn name(text: &str) -> Bytes {
    unescape(text).unwrap_or_else(|_| text.into())
}

pub(super) async fn plan(
    connection: &mut MultiplexedConnection,
    change: &KeyChange,
) -> Result<Vec<Words>, DriverError> {
    match change {
        KeyChange::Create {
            key,
            key_kind,
            values,
            seconds,
        } => {
            must_be_free(connection, key).await?;
            let key = name(key);
            let mut commands = vec![create(&key, *key_kind, values)?];
            if let Some(seconds) = seconds {
                commands.push(expire(key, *seconds));
            }
            Ok(commands)
        }
        KeyChange::SetText { key, from, to } => set_text(connection, key, from, to).await,
        KeyChange::SetEntries { key, changes } => {
            let kind = kind_of(connection, key).await?;
            Entries {
                connection,
                key: name(key),
            }
            .plan(kind, changes)
            .await
        }
        KeyChange::Rename { key, to } => {
            kind_of(connection, key).await?;
            must_be_free(connection, to).await?;
            Ok(vec![Words::new("RENAMENX").word(name(key)).word(name(to))])
        }
        KeyChange::Expire { key, seconds } => {
            kind_of(connection, key).await?;
            Ok(vec![match seconds {
                Some(seconds) => expire(name(key), *seconds),
                None => Words::new("PERSIST").word(name(key)),
            }])
        }
        KeyChange::Delete { key } => {
            kind_of(connection, key).await?;
            Ok(vec![Words::new("UNLINK").word(name(key))])
        }
    }
}

fn expire(key: Bytes, seconds: u32) -> Words {
    Words::new("EXPIRE").word(key).word(seconds.to_string())
}

fn create(key: &[u8], kind: KeyKind, values: &[String]) -> Result<Words, DriverError> {
    let command = |name| Words::new(name).word(key);
    Ok(match (kind, values) {
        (KeyKind::String, [text]) => command("SET").word(text.as_str()),
        (KeyKind::Json, [text]) => command("JSON.SET").word("$").word(json(text)?),
        (KeyKind::List, [entry]) => command("RPUSH").word(entry.as_str()),
        (KeyKind::Set, [member]) => command("SADD").word(member.as_str()),
        (KeyKind::Hash, [field, value]) => {
            command("HSET").word(field.as_str()).word(value.as_str())
        }
        (KeyKind::SortedSet, [member, score_text]) => command("ZADD")
            .word(score(score_text)?)
            .word(member.as_str()),
        _ => return Err(NOT_EDITABLE),
    })
}

fn json(text: &str) -> Result<&str, DriverError> {
    serde_json::from_str::<IgnoredAny>(text)
        .map(|_| text)
        .map_err(|error| DriverError::Database(format!("this is not valid JSON: {error}")))
}

fn score(text: &str) -> Result<&str, DriverError> {
    let text = text.trim();
    match text.parse::<f64>() {
        Ok(number) if !number.is_nan() => Ok(text),
        _ => Err(DriverError::InvalidChange(
            "a score is a number, inf or -inf",
        )),
    }
}

async fn kind_of(
    connection: &mut MultiplexedConnection,
    key: &str,
) -> Result<KeyKind, DriverError> {
    let type_name: String = cmd("TYPE").arg(name(key)).query_async(connection).await?;
    if type_name == "none" {
        return Err(DriverError::UnknownKey(key.to_owned()));
    }
    Ok(kind(&type_name))
}

async fn must_be_free(
    connection: &mut MultiplexedConnection,
    key: &str,
) -> Result<(), DriverError> {
    let taken: bool = cmd("EXISTS").arg(name(key)).query_async(connection).await?;
    if taken {
        return Err(DriverError::Database(format!(
            "there already is a key {key}"
        )));
    }
    Ok(())
}

async fn set_text(
    connection: &mut MultiplexedConnection,
    key: &str,
    from: &str,
    to: &str,
) -> Result<Vec<Words>, DriverError> {
    let kind = kind_of(connection, key).await?;
    let key = name(key);
    let current: Bytes = match kind {
        KeyKind::String => cmd("GET").arg(&key).query_async(connection).await?,
        KeyKind::Json => value::json_text(connection, &key).await?,
        _ => return Err(NOT_EDITABLE),
    };
    if std::str::from_utf8(&current).is_err() {
        return Err(NOT_TEXT);
    }
    if current != from.as_bytes() {
        return Err(CHANGED);
    }
    if kind == KeyKind::String {
        return Ok(vec![Words::new("SET").word(key).word(to).word("KEEPTTL")]);
    }
    let set = Words::new("JSON.SET").word(key.as_slice()).word("$");
    let mut commands = vec![set.word(json(to)?)];
    // JSON.SET has no KEEPTTL: a new document forgets when the key expires.
    let expires: i64 = cmd("PEXPIRETIME").arg(&key).query_async(connection).await?;
    if expires > 0 {
        commands.push(Words::new("PEXPIREAT").word(key).word(expires.to_string()));
    }
    Ok(commands)
}

/// Changes to the entries of one collection.
struct Entries<'a> {
    connection: &'a mut MultiplexedConnection,
    key: Bytes,
}

impl Entries<'_> {
    async fn plan(
        &mut self,
        kind: KeyKind,
        changes: &[EntryChange],
    ) -> Result<Vec<Words>, DriverError> {
        let commands = match kind {
            KeyKind::List => self.list(changes).await?,
            KeyKind::Set => self.set(changes).await?,
            KeyKind::Hash => self.hash(changes).await?,
            KeyKind::SortedSet => self.sorted_set(changes).await?,
            KeyKind::Stream => self.stream(changes)?,
            KeyKind::String | KeyKind::Json | KeyKind::Other => return Err(NOT_EDITABLE),
        };
        if commands.is_empty() {
            return Err(DriverError::InvalidChange("there is nothing to change"));
        }
        Ok(commands)
    }

    fn command(&self, name: &str) -> Words {
        Words::new(name).word(self.key.as_slice())
    }

    async fn list(&mut self, changes: &[EntryChange]) -> Result<Vec<Words>, DriverError> {
        let mut ask = pipe();
        for change in changes {
            if let EntryChange::Update { from, .. } | EntryChange::Delete { from } = change {
                ask.cmd("LINDEX").arg(&self.key).arg(cell(from, 0)?);
            }
        }
        let mut found = self.ask::<Option<Bytes>>(ask).await?.into_iter();
        let mut commands = Vec::new();
        let mut added = Vec::new();
        let mut removed = 0;
        for change in changes {
            match change {
                EntryChange::Insert { values } => added.push(cell(values, 1)?.into()),
                EntryChange::Update { from, to } => {
                    let old = same(found.next().flatten(), cell(from, 1)?)?;
                    let new = edited(old, cell(from, 1)?, cell(to, 1)?)?;
                    commands.push(self.command("LSET").word(cell(from, 0)?).word(new));
                }
                EntryChange::Delete { from } => {
                    same(found.next().flatten(), cell(from, 1)?)?;
                    commands.push(self.command("LSET").word(cell(from, 0)?).word(REMOVED));
                    removed += 1;
                }
            }
        }
        if removed > 0 {
            commands.push(self.command("LREM").word(removed.to_string()).word(REMOVED));
        }
        if !added.is_empty() {
            commands.push(self.command("RPUSH").words(added));
        }
        Ok(commands)
    }

    async fn set(&mut self, changes: &[EntryChange]) -> Result<Vec<Words>, DriverError> {
        let members = self
            .find(changes, |ask, key, member| {
                ask.cmd("SISMEMBER").arg(key).arg(member);
            })
            .await?;
        let mut removed = Vec::new();
        let mut added = Vec::new();
        for change in changes {
            if let EntryChange::Update { from, .. } | EntryChange::Delete { from } = change {
                removed.push(members.get(cell(from, 0)?).ok_or(CHANGED)?.0.clone());
            }
            if let EntryChange::Insert { values: to } | EntryChange::Update { to, .. } = change {
                let member = cell(to, 0)?;
                free("member", member, &members)?;
                added.push(member.into());
            }
        }
        Ok([("SREM", removed), ("SADD", added)]
            .into_iter()
            .filter(|(_, members)| !members.is_empty())
            .map(|(name, members)| self.command(name).words(members))
            .collect())
    }

    async fn hash(&mut self, changes: &[EntryChange]) -> Result<Vec<Words>, DriverError> {
        let fields = self
            .find(changes, |ask, key, field| {
                ask.cmd("HGET").arg(key).arg(field);
            })
            .await?;
        let mut removed = Vec::new();
        let mut commands = Vec::new();
        for change in changes {
            match change {
                EntryChange::Insert { values } => {
                    let field = cell(values, 0)?;
                    free("field", field, &fields)?;
                    commands.push(self.command("HSET").word(field).word(cell(values, 1)?));
                }
                EntryChange::Delete { from } => {
                    removed.push(fields.get(cell(from, 0)?).ok_or(CHANGED)?.0.clone());
                }
                EntryChange::Update { from, to } => {
                    let (field, value) = fields.get(cell(from, 0)?).ok_or(CHANGED)?;
                    let old = same(bytes(value), cell(from, 1)?)?;
                    let new = edited(old, cell(from, 1)?, cell(to, 1)?)?;
                    let expires = self.field_expires(field).await;
                    let target = if cell(to, 0)? == cell(from, 0)? {
                        field.clone()
                    } else {
                        free("field", cell(to, 0)?, &fields)?;
                        removed.push(field.clone());
                        cell(to, 0)?.into()
                    };
                    commands.push(self.command("HSET").word(target.as_slice()).word(new));
                    // HSET forgets when a field expires.
                    if let Some(expires) = expires {
                        commands.push(
                            self.command("HPEXPIREAT")
                                .word(expires.to_string())
                                .word("FIELDS")
                                .word("1")
                                .word(target),
                        );
                    }
                }
            }
        }
        Ok(self.removed_first("HDEL", removed, commands))
    }

    async fn sorted_set(&mut self, changes: &[EntryChange]) -> Result<Vec<Words>, DriverError> {
        let members = self
            .find(changes, |ask, key, member| {
                ask.cmd("ZSCORE").arg(key).arg(member);
            })
            .await?;
        let mut removed = Vec::new();
        let mut commands = Vec::new();
        for change in changes {
            match change {
                EntryChange::Insert { values } => {
                    let member = cell(values, 0)?;
                    free("member", member, &members)?;
                    let score = score(cell(values, 1)?)?;
                    commands.push(self.command("ZADD").word(score).word(member));
                }
                EntryChange::Delete { from } => {
                    removed.push(members.get(cell(from, 0)?).ok_or(CHANGED)?.0.clone());
                }
                EntryChange::Update { from, to } => {
                    let (member, current) = members.get(cell(from, 0)?).ok_or(CHANGED)?;
                    same(bytes(current), cell(from, 1)?)?;
                    let score = score(cell(to, 1)?)?;
                    let target = if cell(to, 0)? == cell(from, 0)? {
                        member.clone()
                    } else {
                        free("member", cell(to, 0)?, &members)?;
                        removed.push(member.clone());
                        cell(to, 0)?.into()
                    };
                    commands.push(self.command("ZADD").word(score).word(target));
                }
            }
        }
        Ok(self.removed_first("ZREM", removed, commands))
    }

    fn stream(&self, changes: &[EntryChange]) -> Result<Vec<Words>, DriverError> {
        let ids: Vec<Bytes> = changes
            .iter()
            .map(|change| match change {
                EntryChange::Delete { from } => Ok(cell(from, 0)?.into()),
                EntryChange::Insert { .. } | EntryChange::Update { .. } => Err(NOT_EDITABLE),
            })
            .collect::<Result<_, DriverError>>()?;
        Ok(self.removed_first("XDEL", ids, Vec::new()))
    }

    fn removed_first(&self, name: &str, removed: Vec<Bytes>, mut then: Vec<Words>) -> Vec<Words> {
        if !removed.is_empty() {
            then.insert(0, self.command(name).words(removed));
        }
        then
    }

    async fn ask<T: FromRedisValue>(
        &mut self,
        ask: redis::Pipeline,
    ) -> Result<Vec<T>, DriverError> {
        if ask.is_empty() {
            return Ok(Vec::new());
        }
        Ok(ask.query_async(self.connection).await?)
    }

    /// The entries the changes name, by the text the user sees, with their bytes and what the
    /// server answers about them. An entry that is no text shows as `\xff`, so when the text itself
    /// is not there, the bytes it may stand for are.
    async fn find(
        &mut self,
        changes: &[EntryChange],
        question: impl Fn(&mut redis::Pipeline, &[u8], &[u8]),
    ) -> Result<HashMap<String, (Bytes, Value)>, DriverError> {
        let mut texts: Vec<&str> = Vec::new();
        for change in changes {
            match change {
                EntryChange::Insert { values } => texts.push(cell(values, 0)?),
                EntryChange::Update { from, to } => texts.extend([cell(from, 0)?, cell(to, 0)?]),
                EntryChange::Delete { from } => texts.push(cell(from, 0)?),
            }
        }
        texts.sort_unstable();
        texts.dedup();
        let mut asked: Vec<(&str, Bytes)> = Vec::new();
        for text in texts {
            if let Ok(escaped) = unescape(text)
                && value_text(escaped.clone()) == text
                && escaped != text.as_bytes()
            {
                asked.push((text, escaped));
            }
            asked.push((text, text.into()));
        }
        let mut ask = pipe();
        for (_, entry) in &asked {
            question(&mut ask, &self.key, entry);
        }
        let answers = self.ask::<Value>(ask).await?;
        Ok(asked
            .into_iter()
            .zip(answers)
            .filter(|(_, answer)| !matches!(answer, Value::Nil | Value::Int(0)))
            .map(|((text, entry), answer)| (text.to_owned(), (entry, answer)))
            .collect())
    }

    /// When a field expires; servers before Redis 7.4 have no such thing.
    async fn field_expires(&mut self, field: &[u8]) -> Option<i64> {
        let times: Vec<i64> = cmd("HPEXPIRETIME")
            .arg(&self.key)
            .arg("FIELDS")
            .arg(1)
            .arg(field)
            .query_async(self.connection)
            .await
            .unwrap_or_default();
        times.first().copied().filter(|time| *time > 0)
    }
}

fn cell(cells: &[String], index: usize) -> Result<&str, DriverError> {
    cells
        .get(index)
        .map(String::as_str)
        .ok_or(DriverError::InvalidChange("an entry is not complete"))
}

fn bytes(value: &Value) -> Option<Bytes> {
    redis::from_redis_value_ref(value).ok()
}

/// The current value, which has to be the one the user saw.
fn same(current: Option<Bytes>, seen: &str) -> Result<Bytes, DriverError> {
    let current = current.ok_or(CHANGED)?;
    if value_text(current.clone()) == seen {
        Ok(current)
    } else {
        Err(CHANGED)
    }
}

/// The new value. One that is not text only stays as it is: what the user edited is not its bytes.
fn edited(old: Bytes, seen: &str, new: &str) -> Result<Bytes, DriverError> {
    if seen == new {
        Ok(old)
    } else if std::str::from_utf8(&old).is_err() {
        Err(NOT_TEXT)
    } else {
        Ok(new.into())
    }
}

fn free(
    what: &str,
    text: &str,
    found: &HashMap<String, (Bytes, Value)>,
) -> Result<(), DriverError> {
    if found.contains_key(text) {
        return Err(DriverError::Database(format!(
            "there already is a {what} {text}"
        )));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_commands_that_can_be_read_back() {
        let commands = [
            Words::new("SET")
                .word("key with spaces")
                .word("it's \"it\"\n"),
            Words::new("SET").word("").word(b"\x00\xff\\".as_slice()),
            Words::new("RPUSH").word("ключ:🔑").word("#1").word("'a'"),
        ];

        let text = to_text(&commands);

        assert_eq!(
            text,
            "SET \"key with spaces\" \"it's \\\"it\\\"\\n\"\n\
             SET \"\" \"\\x00\\xff\\\\\"\n\
             RPUSH ключ:🔑 \"#1\" \"'a'\""
        );
        let read: Vec<Words> = super::super::command::parse(&text)
            .unwrap()
            .into_iter()
            .map(|command| Words(command.into_words()))
            .collect();
        assert_eq!(read, commands);
    }

    #[test]
    fn a_new_key_has_a_first_entry_that_fits_its_type() {
        let create = |kind, values: &[&str]| {
            let values: Vec<String> = values.iter().map(|value| (*value).to_owned()).collect();
            create(b"k", kind, &values).map(|command| to_text(&[command]))
        };

        assert_eq!(create(KeyKind::Hash, &["f", "v"]).unwrap(), "HSET k f v");
        assert_eq!(
            create(KeyKind::SortedSet, &["m", " 1.5 "]).unwrap(),
            "ZADD k 1.5 m"
        );
        assert_eq!(create(KeyKind::Json, &["[1]"]).unwrap(), "JSON.SET k $ [1]");
        assert!(create(KeyKind::Json, &["{"]).is_err());
        assert!(create(KeyKind::SortedSet, &["m", "nan"]).is_err());
        assert!(create(KeyKind::Hash, &["f"]).is_err());
        assert!(create(KeyKind::Stream, &["f", "v"]).is_err());
    }
}
