//! Redis has keys instead of tables and speaks no SQL (D-056). Browsing sends only read commands,
//! with what the user typed as their arguments; `command.rs` runs what the user writes (D-058).

use std::collections::HashSet;
use std::sync::Arc;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use dbrew_core::{
    ConnectionConfig, ConnectionSecrets, Endpoint, FieldValue, KeyChange, KeyEntry, KeyKind,
    KeyPage, KeyQuery, KeyValue, QueryResult, SchemaNode, SchemaNodeKind,
};
use redis::aio::MultiplexedConnection;
use redis::{
    AsyncConnectionConfig, ErrorKind, ProtocolVersion, RedisConnectionInfo, RedisError, Value, cmd,
};
use tokio::io::{AsyncRead, AsyncWrite};
use tokio::net::TcpStream;
use tokio::sync::{Mutex, Notify};

use self::command::Command;
use self::text::{escape, unescape};
use self::tls::Tls;
use crate::sql::Runs;
use crate::{CONNECT_TIMEOUT, Driver, DriverError, KeyDriver, SqlDriver};

mod change;
mod command;
mod text;
mod tls;
mod value;

/// Under `CONNECT_TIMEOUT`, so that the error can say that the server is out of reach.
const REACH_TIMEOUT: Duration = Duration::from_secs(8);
const RESPONSE_TIMEOUT: Duration = Duration::from_secs(30);
/// How long an idle connection may take to show that it is still there.
const PING_TIMEOUT: Duration = Duration::from_secs(3);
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

/// An error before the first answer of Redis, which is where a wrong port or TLS setting shows.
fn connect_error(error: RedisError, tls: bool) -> DriverError {
    let not_redis = error.kind() == ErrorKind::Parse;
    let problem = match (not_redis, tls) {
        (true, false) => {
            "something other than Redis answered: check the port, and turn TLS on if there is a proxy \
             in front of Redis"
        }
        (true, true) => "something other than Redis answered: check the host and port",
        (false, false) if error.is_connection_dropped() => {
            "the server closed the connection: turn TLS on if the server needs it"
        }
        _ => return error.into(),
    };
    DriverError::Database(problem.to_owned())
}

pub(crate) struct Redis {
    server: Server,
    connection: Mutex<MultiplexedConnection>,
    runs: Runs<Arc<Notify>>,
}

/// How to reach the server and log in.
struct Server {
    host: String,
    port: u16,
    tls: Option<Tls>,
    settings: RedisConnectionInfo,
}

pub(crate) async fn connect(
    config: &ConnectionConfig,
    secrets: &ConnectionSecrets,
    tunneled: Option<&str>,
) -> Result<Redis, DriverError> {
    let Endpoint::Server(endpoint) = &config.endpoint else {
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
    let is = |key: &str, value| config.values.get(key) == Some(&FieldValue::Bool(value));
    let tls = if is("tls", true) {
        let host = tunneled.unwrap_or(&endpoint.host);
        Some(Tls::new(host, !is("verifyCertificate", false)).await?)
    } else {
        None
    };
    let server = Server {
        host: endpoint.host.clone(),
        port: endpoint.port,
        tls,
        settings,
    };
    Ok(Redis {
        connection: Mutex::new(
            server
                .open(&server.settings, Some(RESPONSE_TIMEOUT))
                .await?,
        ),
        server,
        runs: Runs::default(),
    })
}

impl Server {
    async fn open(
        &self,
        settings: &RedisConnectionInfo,
        response_timeout: Option<Duration>,
    ) -> Result<MultiplexedConnection, DriverError> {
        let options = AsyncConnectionConfig::new().set_response_timeout(response_timeout);
        let unreachable = |reason| DriverError::Unreachable {
            address: format!("{}:{}", self.host, self.port),
            reason,
        };
        let connecting = TcpStream::connect((self.host.as_str(), self.port));
        let stream = tokio::time::timeout(REACH_TIMEOUT, connecting)
            .await
            .map_err(|_| unreachable(format!("no answer in {} seconds", REACH_TIMEOUT.as_secs())))?
            .map_err(|error| unreachable(error.to_string()))?;
        stream
            .set_nodelay(true)
            .map_err(|error| unreachable(error.to_string()))?;
        match &self.tls {
            Some(tls) => {
                let stream = tls.connect(stream).await?;
                self.log_in(stream, settings, options).await
            }
            None => self.log_in(stream, settings, options).await,
        }
    }

    async fn log_in(
        &self,
        stream: impl AsyncRead + AsyncWrite + Unpin + Send + 'static,
        settings: &RedisConnectionInfo,
        options: AsyncConnectionConfig,
    ) -> Result<MultiplexedConnection, DriverError> {
        let problem = |error| connect_error(error, self.tls.is_some());
        let (mut connection, traffic) =
            MultiplexedConnection::new_with_config(settings, stream, options)
                .await
                .map_err(problem)?;
        // Ends when the last clone of the connection is dropped.
        tokio::spawn(traffic);
        // A server that wants a password says so only when it gets a command.
        let _: u64 = cmd("DBSIZE")
            .query_async(&mut connection)
            .await
            .map_err(problem)?;
        Ok(connection)
    }
}

impl Redis {
    /// The open connection, or a new one when the server or the network has dropped it.
    async fn connection(&self) -> Result<MultiplexedConnection, DriverError> {
        let mut connection = self.connection.lock().await;
        let ping = cmd("PING");
        let answer = ping.exec_async(&mut *connection);
        let alive = match tokio::time::timeout(PING_TIMEOUT, answer).await {
            Ok(Err(error)) => error.code().is_some(),
            Ok(Ok(())) => true,
            Err(_) => false,
        };
        if !alive {
            let opening = self
                .server
                .open(&self.server.settings, Some(RESPONSE_TIMEOUT));
            *connection = tokio::time::timeout(CONNECT_TIMEOUT, opening)
                .await
                .map_err(|_| DriverError::Timeout)??;
        }
        Ok(connection.clone())
    }

    /// Runs the commands on a connection of its own until they are done or `stop_query` closes
    /// it, which also ends a command that waits, such as `BLPOP`.
    async fn run(
        &self,
        run_id: &str,
        text: &str,
        read_only: bool,
    ) -> Result<QueryResult, DriverError> {
        let commands = command::parse(text)?;
        for command in &commands {
            command.check_ends()?;
        }
        if read_only && commands.len() > 1 {
            return Err(DriverError::Forbidden(
                "a read-only query is one command: send the commands one by one",
            ));
        }
        let stop = Arc::new(Notify::new());
        self.runs.start(run_id, Arc::clone(&stop)).await;
        let result = tokio::select! {
            result = self.run_all(&commands, read_only) => result,
            () = stop.notified() => Err(DriverError::Database("the run was stopped".to_owned())),
        };
        self.runs.end(run_id).await;
        result
    }

    /// Gives back the reply of the last command.
    async fn run_all(
        &self,
        commands: &[Command],
        read_only: bool,
    ) -> Result<QueryResult, DriverError> {
        // RESP3 tells maps and numbers apart from lists and text. A command may take any time.
        let settings = self
            .server
            .settings
            .clone()
            .set_protocol(ProtocolVersion::RESP3);
        let opening = self.server.open(&settings, None);
        let mut connection = tokio::time::timeout(CONNECT_TIMEOUT, opening)
            .await
            .map_err(|_| DriverError::Timeout)??;
        let mut reply = Value::Nil;
        for (index, command) in commands.iter().enumerate() {
            if read_only {
                command.check_reads(&mut connection).await?;
            }
            reply = command.run(&mut connection).await.map_err(|error| {
                if index == 0 {
                    return error;
                }
                DriverError::Database(format!(
                    "{error} (command {} of {}; the ones before it did run)",
                    index + 1,
                    commands.len()
                ))
            })?;
        }
        Ok(command::result(reply))
    }
}

#[async_trait]
impl Driver for Redis {
    async fn server_version(&self) -> Result<String, DriverError> {
        let facts: Vec<(String, redis::Value)> = cmd("HELLO")
            .query_async(&mut self.connection().await?)
            .await?;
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
        let keys: u64 = cmd("DBSIZE")
            .query_async(&mut self.connection().await?)
            .await?;
        let database = self.server.settings.db();
        Ok(vec![SchemaNode {
            id: database.to_string(),
            label: format!("Database {database}"),
            kind: SchemaNodeKind::Keys,
            detail: Some(if keys == 1 {
                "1 key".to_owned()
            } else {
                format!("{keys} keys")
            }),
            children: Vec::new(),
        }])
    }

    async fn run_query(&self, run_id: &str, text: &str) -> Result<QueryResult, DriverError> {
        self.run(run_id, text, false).await
    }

    async fn run_read_only(&self, run_id: &str, text: &str) -> Result<QueryResult, DriverError> {
        self.run(run_id, text, true).await
    }

    async fn stop_query(&self, run_id: &str) -> Result<(), DriverError> {
        if let Some(stop) = self.runs.session(run_id).await {
            stop.notify_one();
        }
        Ok(())
    }

    fn unfiltered_writes(&self, _text: &str) -> Vec<String> {
        Vec::new()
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
        let mut connection = self.connection().await?;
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

    async fn key_change_commands(&self, change: &KeyChange) -> Result<String, DriverError> {
        let commands = change::plan(&mut self.connection().await?, change).await?;
        Ok(change::to_text(&commands))
    }

    async fn change_key(&self, change: &KeyChange, shown: &str) -> Result<(), DriverError> {
        // On a connection of its own: what one watches counts for everything that uses it.
        let opening = self
            .server
            .open(&self.server.settings, Some(RESPONSE_TIMEOUT));
        let mut connection = tokio::time::timeout(CONNECT_TIMEOUT, opening)
            .await
            .map_err(|_| DriverError::Timeout)??;
        let _: () = cmd("WATCH")
            .arg(change::watched(change))
            .query_async(&mut connection)
            .await?;
        let commands = change::plan(&mut connection, change).await?;
        if change::to_text(&commands) != shown {
            return Err(DriverError::InvalidChange(
                "the key changed in the meantime: check the commands again",
            ));
        }
        change::run(&mut connection, &commands).await
    }

    async fn key_value(&self, key: &str, cursor: Option<&str>) -> Result<KeyValue, DriverError> {
        let mut connection = self.connection().await?;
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
    connection: &mut MultiplexedConnection,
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
    use std::collections::{BTreeMap, BTreeSet};

    use dbrew_core::ServerEndpoint;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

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

    #[tokio::test]
    async fn says_that_a_web_server_is_not_redis() {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            let _ = stream.read(&mut [0; 1024]).await;
            let _ = stream.write_all(b"HTTP/1.1 400 Bad Request\r\n\r\n").await;
            let _ = stream.read(&mut [0; 1024]).await;
        });
        let config = ConnectionConfig {
            endpoint: Endpoint::Server(ServerEndpoint {
                host: "127.0.0.1".to_owned(),
                port,
                ssh: None,
            }),
            auth_method: None,
            values: BTreeMap::new(),
            saved_secrets: BTreeSet::new(),
        };

        let error = connect(&config, &ConnectionSecrets::default(), None)
            .await
            .err()
            .unwrap();

        assert!(
            error
                .to_string()
                .starts_with("something other than Redis answered"),
            "{error}"
        );
    }

    #[test]
    fn refuses_a_cursor_that_is_no_number() {
        assert_eq!(cursor_number(Some("0-1")), Err(INVALID_CURSOR));
    }
}
