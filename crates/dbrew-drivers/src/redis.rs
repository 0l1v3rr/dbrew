//! Redis has keys instead of tables and speaks no SQL (D-056). Only read commands are sent, with
//! what the user typed as their arguments.

use std::collections::HashSet;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use dbrew_core::{
    ConnectionConfig, ConnectionSecrets, Endpoint, FieldValue, KeyEntry, KeyKind, KeyPage,
    KeyQuery, KeyValue, SchemaNode, SchemaNodeKind, ServerEndpoint,
};
use redis::aio::{ConnectionManager, ConnectionManagerConfig};
use redis::{
    AsyncConnectionConfig, Client, IntoConnectionInfo, RedisConnectionInfo, RedisError, cmd,
};

use self::text::{escape, unescape};
use crate::{CONNECT_TIMEOUT, Driver, DriverError, KeyDriver, SqlDriver};

mod text;
mod value;

const RESPONSE_TIMEOUT: Duration = Duration::from_secs(30);
const KEYS_PER_PAGE: usize = 1000;
/// How long a page looks for keys before it gives back what it has.
const SCAN_TIME: Duration = Duration::from_secs(2);

const NO_SQL: DriverError =
    DriverError::Forbidden("Redis has keys instead of tables and does not speak SQL");
const INVALID_CURSOR: DriverError = DriverError::InvalidFilter("this is not the cursor of a page");

impl From<RedisError> for DriverError {
    fn from(error: RedisError) -> Self {
        if error.is_timeout() {
            return DriverError::Database("the server did not answer in time".to_owned());
        }
        DriverError::Database(match (error.code(), error.detail()) {
            (Some("ERR") | None, Some(detail)) => detail.to_owned(),
            (Some(code), Some(detail)) => format!("{code} {detail}"),
            _ => error.to_string(),
        })
    }
}

fn connect_error(error: RedisError, server: &ServerEndpoint) -> DriverError {
    if error.is_timeout() {
        DriverError::Timeout
    } else if error.is_io_error() {
        DriverError::Unreachable {
            address: format!("{}:{}", server.host, server.port),
            reason: error.to_string(),
        }
    } else {
        error.into()
    }
}

pub(crate) struct Redis {
    manager: ConnectionManager,
    database: i32,
}

pub(crate) async fn connect(
    config: &ConnectionConfig,
    secrets: &ConnectionSecrets,
) -> Result<Redis, DriverError> {
    let Endpoint::Server(server) = &config.endpoint else {
        return Err(DriverError::InvalidSettings(
            "Redis needs a host and a port",
        ));
    };
    let database = match config.values.get("database") {
        Some(FieldValue::Number(index)) => *index,
        _ => 0,
    };
    let mut settings = RedisConnectionInfo::default().set_db(database.into());
    if let Some(user) = config.text("user") {
        settings = settings.set_username(user);
    }
    if let Some(password) = secrets.get("password") {
        settings = settings.set_password(password);
    }
    let info = (server.host.as_str(), server.port)
        .into_connection_info()?
        .set_redis_settings(settings);
    let client = Client::open(info)?;

    // The manager keeps retrying a refused connection, which hides the reason. One plain
    // connection first fails at once with the real error. A server that wants a password says so
    // only when it gets a command.
    let options = AsyncConnectionConfig::new()
        .set_connection_timeout(Some(CONNECT_TIMEOUT))
        .set_response_timeout(Some(CONNECT_TIMEOUT));
    let mut probe = client
        .get_multiplexed_async_connection_with_config(&options)
        .await
        .map_err(|error| connect_error(error, server))?;
    let _: u64 = cmd("DBSIZE").query_async(&mut probe).await?;

    let options = ConnectionManagerConfig::new()
        .set_connection_timeout(Some(CONNECT_TIMEOUT))
        .set_response_timeout(Some(RESPONSE_TIMEOUT));
    Ok(Redis {
        manager: ConnectionManager::new_with_config(client, options).await?,
        database,
    })
}

#[async_trait]
impl Driver for Redis {
    async fn server_version(&self) -> Result<String, DriverError> {
        let facts: Vec<(String, redis::Value)> =
            cmd("HELLO").query_async(&mut self.manager.clone()).await?;
        let fact = |name: &str| {
            facts
                .iter()
                .find(|(key, _)| key == name)
                .and_then(|(_, value)| redis::from_redis_value_ref::<String>(value).ok())
        };
        let version = fact("version").unwrap_or_default();
        let label = match fact("server").as_deref() {
            Some("valkey") => "Valkey",
            _ => "Redis",
        };
        Ok(format!("{label} {version}").trim_end().to_owned())
    }

    async fn schema(&self) -> Result<Vec<SchemaNode>, DriverError> {
        let keys: u64 = cmd("DBSIZE").query_async(&mut self.manager.clone()).await?;
        Ok(vec![SchemaNode {
            id: self.database.to_string(),
            label: format!("Database {}", self.database),
            kind: SchemaNodeKind::Keys,
            detail: Some(if keys == 1 {
                "1 key".to_owned()
            } else {
                format!("{keys} keys")
            }),
            children: Vec::new(),
        }])
    }

    fn sql(&self) -> Result<&(dyn SqlDriver + 'static), DriverError> {
        Err(NO_SQL)
    }

    fn keys(&self) -> Result<&(dyn KeyDriver + 'static), DriverError> {
        Ok(self)
    }

    /// The connection closes when the driver is dropped.
    async fn close(&self) {}
}

#[async_trait]
impl KeyDriver for Redis {
    async fn key_page(&self, query: &KeyQuery) -> Result<KeyPage, DriverError> {
        let mut connection = self.manager.clone();
        let started = Instant::now();
        let mut cursor = cursor_number(query.cursor.as_deref())?;
        let mut seen = HashSet::new();
        let mut keys = Vec::new();
        loop {
            let mut scan = cmd("SCAN");
            scan.arg(cursor).arg("COUNT").arg(KEYS_PER_PAGE);
            if !query.filter.is_empty() {
                scan.arg("MATCH").arg(pattern(&query.filter));
            }
            if let Some(name) = query.kind.and_then(type_name) {
                scan.arg("TYPE").arg(name);
            }
            let (next, mut names): (u64, Vec<Vec<u8>>) = scan.query_async(&mut connection).await?;
            names.retain(|name| seen.insert(name.clone()));
            keys.extend(entries(&mut connection, &names, query.kind).await?);
            cursor = next;
            if cursor == 0 || keys.len() >= KEYS_PER_PAGE || started.elapsed() >= SCAN_TIME {
                return Ok(KeyPage {
                    keys,
                    cursor: next_scan(cursor),
                });
            }
        }
    }

    async fn key_value(&self, key: &str, cursor: Option<&str>) -> Result<KeyValue, DriverError> {
        let mut connection = self.manager.clone();
        let name = unescape(key)?;
        let (type_name, ttl): (String, i64) = redis::pipe()
            .cmd("TYPE")
            .arg(&name)
            .cmd("PTTL")
            .arg(&name)
            .query_async(&mut connection)
            .await?;
        if type_name == "none" {
            return Err(DriverError::UnknownKey(key.to_owned()));
        }
        let size: Option<f64> = cmd("MEMORY")
            .arg("USAGE")
            .arg(&name)
            .query_async(&mut connection)
            .await
            .unwrap_or_default();
        let kind = kind(&type_name);
        Ok(KeyValue {
            kind,
            type_name,
            ttl_ms: (ttl >= 0).then_some(ttl as f64),
            size_bytes: size,
            content: value::content(&mut connection, &name, kind, cursor).await?,
        })
    }
}

/// The keys with their types. A key that has expired since the scan is left out.
async fn entries(
    connection: &mut ConnectionManager,
    names: &[Vec<u8>],
    wanted: Option<KeyKind>,
) -> Result<Vec<KeyEntry>, DriverError> {
    if names.is_empty() {
        return Ok(Vec::new());
    }
    let mut types = redis::pipe();
    for name in names {
        types.cmd("TYPE").arg(name);
    }
    let types: Vec<String> = types.query_async(connection).await?;
    Ok(names
        .iter()
        .zip(types)
        .filter(|(_, type_name)| type_name != "none")
        .map(|(name, type_name)| KeyEntry {
            name: escape(name),
            kind: kind(&type_name),
        })
        .filter(|entry| wanted.is_none_or(|kind| entry.kind == kind))
        .collect())
}

/// The pattern for `SCAN`. A filter without a wildcard is a part of the name, written as in
/// `KeyEntry`.
fn pattern(filter: &str) -> Vec<u8> {
    if filter.contains(['*', '?', '[']) {
        return filter.as_bytes().to_vec();
    }
    let mut pattern = vec![b'*'];
    for byte in unescape(filter).unwrap_or_else(|_| filter.as_bytes().to_vec()) {
        if byte == b'\\' {
            pattern.push(b'\\');
        }
        pattern.push(byte);
    }
    pattern.push(b'*');
    pattern
}

fn kind(type_name: &str) -> KeyKind {
    match type_name {
        "string" => KeyKind::String,
        "list" => KeyKind::List,
        "set" => KeyKind::Set,
        "hash" => KeyKind::Hash,
        "zset" => KeyKind::SortedSet,
        "stream" => KeyKind::Stream,
        "ReJSON-RL" => KeyKind::Json,
        _ => KeyKind::Other,
    }
}

/// The type for `SCAN` to filter by; `Other` is several.
fn type_name(kind: KeyKind) -> Option<&'static str> {
    match kind {
        KeyKind::String => Some("string"),
        KeyKind::List => Some("list"),
        KeyKind::Set => Some("set"),
        KeyKind::Hash => Some("hash"),
        KeyKind::SortedSet => Some("zset"),
        KeyKind::Stream => Some("stream"),
        KeyKind::Json => Some("ReJSON-RL"),
        KeyKind::Other => None,
    }
}

fn cursor_number(cursor: Option<&str>) -> Result<u64, DriverError> {
    cursor.map_or(Ok(0), |cursor| cursor.parse().map_err(|_| INVALID_CURSOR))
}

fn next_scan(cursor: u64) -> Option<String> {
    (cursor != 0).then(|| cursor.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filters_by_the_type_that_makes_a_kind() {
        for kind_of_key in [
            KeyKind::String,
            KeyKind::List,
            KeyKind::Set,
            KeyKind::Hash,
            KeyKind::SortedSet,
            KeyKind::Stream,
            KeyKind::Json,
        ] {
            assert_eq!(type_name(kind_of_key).map(kind), Some(kind_of_key));
        }
    }

    #[test]
    fn looks_for_a_part_of_the_name_unless_there_is_a_wildcard() {
        let cases: [(&str, &[u8]); 6] = [
            ("cart", b"*cart*"),
            ("shop:cart:*", b"shop:cart:*"),
            ("user:?", b"user:?"),
            ("key:\\xff", b"*key:\xff*"),
            ("C:\\\\temp", b"*C:\\\\temp*"),
            ("C:\\temp", b"*C:\\\\temp*"),
        ];
        for (filter, expected) in cases {
            assert_eq!(pattern(filter), expected, "{filter}");
        }
    }

    #[test]
    fn refuses_a_cursor_that_is_no_number() {
        assert_eq!(cursor_number(Some("0-1")), Err(INVALID_CURSOR));
    }
}
