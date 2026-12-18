use dbrew_core::{McpCall, McpLogEntry, McpSettings};
use sha2::{Digest, Sha256};

use crate::{Store, StoreError};

const SETTINGS_KEY: &str = "mcp";
const TOKEN_HASH_KEY: &str = "mcp_token_hash";
const TOKEN_SECRET: &str = "mcp/token";
const LOG_SIZE: u32 = 1000;

#[derive(sqlx::FromRow)]
struct LogRow {
    id: u32,
    at: String,
    client: Option<String>,
    connection: Option<String>,
    tool: String,
    statement: Option<String>,
    ok: bool,
    outcome: String,
    duration_ms: u32,
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// The form the MCP token is saved and compared in, so checking a request never reads the
/// keychain.
pub fn hash_token(token: &str) -> String {
    hex(&Sha256::digest(token.as_bytes()))
}

impl Store {
    pub async fn mcp_settings(&self) -> Result<McpSettings, StoreError> {
        self.json_setting(SETTINGS_KEY).await
    }

    pub async fn set_mcp_settings(&self, settings: McpSettings) -> Result<(), StoreError> {
        self.set_json_setting(SETTINGS_KEY, &settings).await
    }

    /// The hash of the token an AI client must send. The first call creates the token.
    pub async fn mcp_token_hash(&self) -> Result<String, StoreError> {
        if let Some(hash) = self.setting(TOKEN_HASH_KEY).await? {
            return Ok(hash);
        }
        Ok(hash_token(&self.new_mcp_token().await?))
    }

    /// The token itself, from the keychain, to show it to the user.
    pub async fn mcp_token(&self) -> Result<String, StoreError> {
        let found = self
            .get_secrets(vec![(String::new(), TOKEN_SECRET.to_owned())])
            .await?;
        match found.into_iter().next() {
            Some((_, token)) => Ok(token),
            None => self.new_mcp_token().await,
        }
    }

    /// Replaces the token: a client that sends the old one is refused from now on.
    pub async fn new_mcp_token(&self) -> Result<String, StoreError> {
        let mut bytes = [0_u8; 32];
        getrandom::fill(&mut bytes).map_err(|error| StoreError::Token(error.to_string()))?;
        let token = hex(&bytes);
        self.set_secrets(vec![(TOKEN_SECRET.to_owned(), token.clone())])
            .await?;
        self.set_setting(TOKEN_HASH_KEY, &hash_token(&token))
            .await?;
        Ok(token)
    }

    /// Adds the call to the activity log, which keeps the newest `LOG_SIZE` calls.
    pub async fn log_mcp_call(&self, call: &McpCall) -> Result<(), StoreError> {
        sqlx::query(
            "INSERT INTO mcp_log (client, connection, tool, statement, ok, outcome, duration_ms) \
             VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&call.client)
        .bind(&call.connection)
        .bind(call.tool)
        .bind(&call.statement)
        .bind(call.ok)
        .bind(&call.outcome)
        .bind(call.duration_ms)
        .execute(&self.pool)
        .await?;
        sqlx::query("DELETE FROM mcp_log WHERE id <= (SELECT MAX(id) FROM mcp_log) - ?")
            .bind(LOG_SIZE)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// The newest calls first.
    pub async fn mcp_log(&self, limit: u32) -> Result<Vec<McpLogEntry>, StoreError> {
        let rows: Vec<LogRow> = sqlx::query_as(
            "SELECT id, at, client, connection, tool, statement, ok, outcome, duration_ms \
             FROM mcp_log ORDER BY id DESC LIMIT ?",
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(|row| McpLogEntry {
                id: row.id,
                at: row.at,
                client: row.client,
                connection: row.connection,
                tool: row.tool,
                statement: row.statement,
                ok: row.ok,
                outcome: row.outcome,
                duration_ms: row.duration_ms,
            })
            .collect())
    }

    pub async fn clear_mcp_log(&self) -> Result<(), StoreError> {
        sqlx::query("DELETE FROM mcp_log")
            .execute(&self.pool)
            .await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use dbrew_core::AiAccess;

    use super::*;
    use crate::tests::{new_connection, test_store};

    fn call(tool: &'static str) -> McpCall {
        McpCall {
            client: Some("claude-code".to_owned()),
            connection: Some("shop".to_owned()),
            tool,
            statement: Some("SELECT 1".to_owned()),
            ok: true,
            outcome: "1 row".to_owned(),
            duration_ms: 12,
        }
    }

    #[tokio::test]
    async fn the_server_is_on_with_no_port_chosen_until_the_user_changes_it() {
        let (store, _) = test_store().await;

        assert_eq!(store.mcp_settings().await.unwrap(), McpSettings::default());
    }

    #[tokio::test]
    async fn keeps_the_saved_settings() {
        let (store, _) = test_store().await;
        let settings = McpSettings {
            enabled: false,
            port: Some(9000),
        };

        store.set_mcp_settings(settings).await.unwrap();

        assert_eq!(store.mcp_settings().await.unwrap(), settings);
    }

    #[tokio::test]
    async fn the_first_token_is_created_on_demand_and_kept_in_the_keychain() {
        let (store, secrets) = test_store().await;

        let hash = store.mcp_token_hash().await.unwrap();

        let token = secrets.get(TOKEN_SECRET).unwrap();
        assert_eq!((token.len(), hash_token(&token)), (64, hash));
    }

    #[tokio::test]
    async fn shows_the_token_the_hash_belongs_to() {
        let (store, _) = test_store().await;
        let hash = store.mcp_token_hash().await.unwrap();

        let token = store.mcp_token().await.unwrap();

        assert_eq!(hash_token(&token), hash);
    }

    #[tokio::test]
    async fn a_new_token_replaces_the_old_one() {
        let (store, _) = test_store().await;
        let old = store.mcp_token().await.unwrap();

        let new = store.new_mcp_token().await.unwrap();

        let hash = store.mcp_token_hash().await.unwrap();
        assert_eq!((hash == hash_token(&new), new == old), (true, false));
    }

    #[tokio::test]
    async fn the_token_itself_is_never_written_to_the_database() {
        let (store, _) = test_store().await;
        let token = store.mcp_token().await.unwrap();

        let stored: Vec<String> = sqlx::query_scalar("SELECT value FROM settings")
            .fetch_all(&store.pool)
            .await
            .unwrap();

        assert!(stored.iter().all(|value| !value.contains(&token)));
    }

    #[tokio::test]
    async fn lists_the_newest_call_first() {
        let (store, _) = test_store().await;
        store.log_mcp_call(&call("query")).await.unwrap();
        store.log_mcp_call(&call("execute")).await.unwrap();

        let log = store.mcp_log(10).await.unwrap();

        let tools: Vec<&str> = log.iter().map(|entry| entry.tool.as_str()).collect();
        assert_eq!(tools, ["execute", "query"]);
    }

    #[tokio::test]
    async fn keeps_only_the_newest_calls() {
        let (store, _) = test_store().await;
        for _ in 0..LOG_SIZE + 5 {
            store.log_mcp_call(&call("query")).await.unwrap();
        }

        let log = store.mcp_log(u32::MAX).await.unwrap();

        assert_eq!(log.len(), usize::try_from(LOG_SIZE).unwrap());
    }

    #[tokio::test]
    async fn clears_the_log() {
        let (store, _) = test_store().await;
        store.log_mcp_call(&call("query")).await.unwrap();

        store.clear_mcp_log().await.unwrap();

        assert!(store.mcp_log(10).await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn a_new_connection_lets_the_ai_read() {
        let (store, _) = test_store().await;

        let created = store
            .create_connection(&new_connection(None), &Default::default())
            .await
            .unwrap();

        let stored = store.connection(&created.id).await.unwrap();
        assert_eq!(stored.ai_access, AiAccess::Read);
    }

    #[tokio::test]
    async fn changes_the_ai_access_of_a_connection() {
        let (store, _) = test_store().await;
        let created = store
            .create_connection(&new_connection(None), &Default::default())
            .await
            .unwrap();

        store
            .set_connection_ai_access(&created.id, AiAccess::None)
            .await
            .unwrap();

        let stored = store.connection(&created.id).await.unwrap();
        assert_eq!(stored.ai_access, AiAccess::None);
    }

    #[tokio::test]
    async fn refuses_to_change_the_access_of_a_connection_that_does_not_exist() {
        let (store, _) = test_store().await;

        let error = store
            .set_connection_ai_access("nope", AiAccess::None)
            .await
            .unwrap_err();

        assert!(matches!(error, StoreError::ConnectionNotFound(id) if id == "nope"));
    }
}
