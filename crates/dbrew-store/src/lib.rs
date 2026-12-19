use std::path::Path;
use std::str::FromStr;
use std::sync::Arc;

use dbrew_core::{EmptyProjectName, InvalidConnection, Preferences, SavedTabs, Theme};
use sqlx::SqlitePool;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};

macro_rules! next_position {
    ($rows:literal) => {
        concat!("(SELECT COALESCE(MAX(position), -1) + 1 FROM ", $rows, ")")
    };
}

mod connections;
mod mcp;
mod projects;
mod secrets;
mod ssh_hosts;

pub use mcp::hash_token;
pub use secrets::{Keychain, MemorySecrets, SecretError, SecretStore, connection_secret_key};

static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!("./migrations");

const THEME_KEY: &str = "theme";
const RECONNECT_KEY: &str = "reconnect";
const PREFERENCES_KEY: &str = "preferences";
const TABS_KEY: &str = "tabs";

#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error("database error: {0}")]
    Database(#[from] sqlx::Error),
    #[error("could not update the database schema: {0}")]
    Migration(#[from] sqlx::migrate::MigrateError),
    #[error("stored setting {key} has an unknown value {value:?}")]
    InvalidSetting { key: &'static str, value: String },
    #[error(transparent)]
    InvalidConnection(#[from] InvalidConnection),
    #[error(transparent)]
    InvalidProject(#[from] EmptyProjectName),
    #[error("connection {0} does not exist")]
    ConnectionNotFound(String),
    #[error("project {0} does not exist")]
    ProjectNotFound(String),
    #[error("stored connection {id} cannot be read: {source}")]
    CorruptConnection {
        id: String,
        #[source]
        source: Box<dyn std::error::Error + Send + Sync>,
    },
    #[error("could not serialize the connection: {0}")]
    Serialize(#[source] serde_json::Error),
    #[error("could not serialize the setting: {0}")]
    SerializeSetting(#[source] serde_json::Error),
    #[error(transparent)]
    Secret(#[from] SecretError),
    #[error("the keychain task failed: {0}")]
    SecretTask(#[from] tokio::task::JoinError),
    #[error("could not create a token: {0}")]
    Token(String),
}

#[derive(Clone)]
pub struct Store {
    pool: SqlitePool,
    secrets: Arc<dyn SecretStore>,
}

impl Store {
    pub async fn open(path: &Path, secrets: Arc<dyn SecretStore>) -> Result<Self, StoreError> {
        let options = SqliteConnectOptions::new()
            .filename(path)
            .create_if_missing(true)
            .journal_mode(SqliteJournalMode::Wal);
        let pool = connect(options, 4).await?;
        back_up_before_migrating(&pool, path).await?;
        Self::migrate(pool, secrets).await
    }

    pub async fn in_memory(secrets: Arc<dyn SecretStore>) -> Result<Self, StoreError> {
        let options = SqliteConnectOptions::from_str("sqlite::memory:")?;
        Self::migrate(connect(options, 1).await?, secrets).await
    }

    async fn migrate(pool: SqlitePool, secrets: Arc<dyn SecretStore>) -> Result<Self, StoreError> {
        MIGRATOR.run(&pool).await?;
        Ok(Self { pool, secrets })
    }

    pub async fn theme(&self) -> Result<Theme, StoreError> {
        match self.setting(THEME_KEY).await? {
            None => Ok(Theme::default()),
            Some(value) => value.parse().map_err(|_| StoreError::InvalidSetting {
                key: THEME_KEY,
                value,
            }),
        }
    }

    pub async fn set_theme(&self, theme: Theme) -> Result<(), StoreError> {
        self.set_setting(THEME_KEY, theme.as_str()).await
    }

    /// Whether the connections left open are opened again at the next start. Off by default.
    pub async fn reconnect(&self) -> Result<bool, StoreError> {
        Ok(self.setting(RECONNECT_KEY).await?.as_deref() == Some("true"))
    }

    pub async fn set_reconnect(&self, reconnect: bool) -> Result<(), StoreError> {
        self.set_setting(RECONNECT_KEY, if reconnect { "true" } else { "false" })
            .await
    }

    pub async fn preferences(&self) -> Result<Preferences, StoreError> {
        let preferences: Preferences = self.json_setting(PREFERENCES_KEY).await?;
        Ok(preferences.clamped())
    }

    pub async fn set_preferences(&self, preferences: Preferences) -> Result<(), StoreError> {
        self.set_json_setting(PREFERENCES_KEY, &preferences.clamped())
            .await
    }

    /// The tabs to open at startup: the ones of the last session while Restore Tabs is on.
    pub async fn tabs_to_restore(&self) -> Result<SavedTabs, StoreError> {
        if self.preferences().await?.restore_tabs {
            self.json_setting(TABS_KEY).await
        } else {
            Ok(SavedTabs::default())
        }
    }

    pub async fn set_tabs(&self, tabs: &SavedTabs) -> Result<(), StoreError> {
        self.set_json_setting(TABS_KEY, tabs).await
    }

    async fn json_setting<T: Default + serde::de::DeserializeOwned>(
        &self,
        key: &'static str,
    ) -> Result<T, StoreError> {
        match self.setting(key).await? {
            None => Ok(T::default()),
            Some(value) => {
                serde_json::from_str(&value).map_err(|_| StoreError::InvalidSetting { key, value })
            }
        }
    }

    async fn set_json_setting<T: serde::Serialize>(
        &self,
        key: &str,
        value: &T,
    ) -> Result<(), StoreError> {
        let json = serde_json::to_string(value).map_err(StoreError::SerializeSetting)?;
        self.set_setting(key, &json).await
    }

    async fn setting(&self, key: &str) -> Result<Option<String>, StoreError> {
        let value = sqlx::query_scalar("SELECT value FROM settings WHERE key = ?")
            .bind(key)
            .fetch_optional(&self.pool)
            .await?;
        Ok(value)
    }

    async fn set_setting(&self, key: &str, value: &str) -> Result<(), StoreError> {
        sqlx::query(
            "INSERT INTO settings (key, value) VALUES (?, ?) \
             ON CONFLICT (key) DO UPDATE SET value = excluded.value",
        )
        .bind(key)
        .bind(value)
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}

async fn connect(
    options: SqliteConnectOptions,
    max_connections: u32,
) -> Result<SqlitePool, StoreError> {
    Ok(SqlitePoolOptions::new()
        .max_connections(max_connections)
        .connect_with(options)
        .await?)
}

/// Before a new version changes the schema of an existing store, a copy of it goes next to it,
/// for example `dbrew-backup-0007.sqlite` for a store at migration 7. A copy that is already
/// there is kept: it is the state before the first try.
async fn back_up_before_migrating(pool: &SqlitePool, path: &Path) -> Result<(), StoreError> {
    let migrated: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_sqlx_migrations')",
    )
    .fetch_one(pool)
    .await?;
    if !migrated {
        return Ok(());
    }
    let applied: i64 =
        sqlx::query_scalar("SELECT COALESCE(MAX(version), 0) FROM _sqlx_migrations WHERE success")
            .fetch_one(pool)
            .await?;
    let latest = MIGRATOR.iter().map(|migration| migration.version).max();
    if latest.is_none_or(|latest| latest <= applied) {
        return Ok(());
    }
    let stem = path.file_stem().unwrap_or_default().to_string_lossy();
    let backup = path.with_file_name(format!("{stem}-backup-{applied:04}.sqlite"));
    if !backup.exists() {
        sqlx::query("VACUUM INTO ?")
            .bind(backup.to_string_lossy())
            .execute(pool)
            .await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use dbrew_core::{
        AiAccess, ConnectionConfig, ConnectionInput, Endpoint, Engine, FieldValue, SavedTab,
        ServerEndpoint,
    };

    use super::*;

    pub(crate) async fn test_store() -> (Store, Arc<MemorySecrets>) {
        let secrets = Arc::new(MemorySecrets::default());
        let store = Store::in_memory(secrets.clone()).await.unwrap();
        (store, secrets)
    }

    pub(crate) async fn locked_store() -> Store {
        Store::in_memory(Arc::new(secrets::tests::LockedKeychain))
            .await
            .unwrap()
    }

    pub(crate) fn server_config() -> ConnectionConfig {
        ConnectionConfig {
            endpoint: Endpoint::Server(ServerEndpoint {
                host: "localhost".to_owned(),
                port: 54320,
                ssh: None,
            }),
            auth_method: Some("password".to_owned()),
            values: BTreeMap::from([
                ("database".to_owned(), FieldValue::Text("shop".to_owned())),
                ("user".to_owned(), FieldValue::Text("dbrew".to_owned())),
            ]),
            saved_secrets: ["password".to_owned()].into(),
        }
    }

    pub(crate) fn new_connection(project_id: Option<&str>) -> ConnectionInput {
        ConnectionInput {
            project_id: project_id.map(str::to_owned),
            name: None,
            engine: Engine::Postgres,
            environment: None,
            ai_access: AiAccess::default(),
            config: server_config(),
        }
    }

    #[tokio::test]
    async fn defaults_to_the_dark_theme() {
        let (store, _) = test_store().await;

        assert_eq!(store.theme().await.unwrap(), Theme::Dark);
    }

    #[tokio::test]
    async fn keeps_the_last_saved_theme() {
        let (store, _) = test_store().await;

        store.set_theme(Theme::Light).await.unwrap();
        store.set_theme(Theme::System).await.unwrap();

        assert_eq!(store.theme().await.unwrap(), Theme::System);
    }

    #[tokio::test]
    async fn keeps_reconnect_off_until_it_is_turned_on() {
        let (store, _) = test_store().await;

        let default = store.reconnect().await.unwrap();
        store.set_reconnect(true).await.unwrap();

        assert_eq!((default, store.reconnect().await.unwrap()), (false, true));
    }

    #[tokio::test]
    async fn backs_up_a_store_that_needs_new_migrations() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("dbrew.sqlite");
        let store = Store::open(&path, Arc::new(MemorySecrets::default()))
            .await
            .unwrap();
        let latest = MIGRATOR
            .iter()
            .map(|migration| migration.version)
            .max()
            .unwrap();
        let backup = dir
            .path()
            .join(format!("dbrew-backup-{:04}.sqlite", latest - 1));

        back_up_before_migrating(&store.pool, &path).await.unwrap();
        assert!(!backup.exists());

        sqlx::query("DELETE FROM _sqlx_migrations WHERE version = ?")
            .bind(latest)
            .execute(&store.pool)
            .await
            .unwrap();
        back_up_before_migrating(&store.pool, &path).await.unwrap();

        let copy = connect(SqliteConnectOptions::new().filename(&backup), 1)
            .await
            .unwrap();
        let applied: i64 = sqlx::query_scalar("SELECT MAX(version) FROM _sqlx_migrations")
            .fetch_one(&copy)
            .await
            .unwrap();
        assert_eq!(applied, latest - 1);
    }

    #[tokio::test]
    async fn starts_with_the_default_preferences() {
        let (store, _) = test_store().await;

        assert_eq!(store.preferences().await.unwrap(), Preferences::default());
    }

    #[tokio::test]
    async fn keeps_saved_preferences_inside_their_ranges() {
        let (store, _) = test_store().await;
        let saved = Preferences {
            restore_tabs: false,
            row_limit: 1000,
            font_size: 200,
            line_numbers: false,
            check_for_updates: false,
        };

        store.set_preferences(saved).await.unwrap();

        assert_eq!(
            store.preferences().await.unwrap(),
            Preferences {
                font_size: 16,
                ..saved
            }
        );
    }

    fn one_tab() -> SavedTabs {
        SavedTabs {
            tabs: vec![
                SavedTab::Table {
                    id: "c1:public.orders".to_owned(),
                    title: "orders".to_owned(),
                    connection_id: "c1".to_owned(),
                    node_id: "public.orders".to_owned(),
                },
                SavedTab::Query {
                    id: "c1:query:1".to_owned(),
                    title: "Query 1".to_owned(),
                    connection_id: "c1".to_owned(),
                    node_id: Some("public.orders".to_owned()),
                    sql: "SELECT 1;".to_owned(),
                },
            ],
            active_id: Some("c1:public.orders".to_owned()),
        }
    }

    #[tokio::test]
    async fn restores_the_tabs_of_the_last_session() {
        let (store, _) = test_store().await;

        store.set_tabs(&one_tab()).await.unwrap();

        assert_eq!(store.tabs_to_restore().await.unwrap(), one_tab());
    }

    #[tokio::test]
    async fn rewrites_tabs_saved_before_query_tabs() {
        let (store, _) = test_store().await;
        store
            .set_setting(
                TABS_KEY,
                r#"{"tabs":[{"id":"c1:public.orders","title":"orders","connectionId":"c1","nodeId":"public.orders"}],"activeId":"c1:public.orders"}"#,
            )
            .await
            .unwrap();

        sqlx::query(include_str!("../migrations/0006_tab_kinds.sql"))
            .execute(&store.pool)
            .await
            .unwrap();

        let tabs = store.tabs_to_restore().await.unwrap();
        assert_eq!(
            tabs,
            SavedTabs {
                tabs: vec![SavedTab::Table {
                    id: "c1:public.orders".to_owned(),
                    title: "orders".to_owned(),
                    connection_id: "c1".to_owned(),
                    node_id: "public.orders".to_owned(),
                }],
                active_id: Some("c1:public.orders".to_owned()),
            }
        );
    }

    #[tokio::test]
    async fn restores_no_tabs_while_restore_tabs_is_off() {
        let (store, _) = test_store().await;
        store.set_tabs(&one_tab()).await.unwrap();

        store
            .set_preferences(Preferences {
                restore_tabs: false,
                ..Preferences::default()
            })
            .await
            .unwrap();

        assert_eq!(store.tabs_to_restore().await.unwrap(), SavedTabs::default());
    }

    #[tokio::test]
    async fn reports_an_unknown_stored_theme() {
        let (store, _) = test_store().await;
        store.set_setting(THEME_KEY, "sepia").await.unwrap();

        let error = store.theme().await.unwrap_err();

        assert!(matches!(error, StoreError::InvalidSetting { value, .. } if value == "sepia"));
    }

    #[tokio::test]
    async fn persists_the_theme_in_a_file() {
        let path =
            std::env::temp_dir().join(format!("dbrew-store-test-{}.sqlite", std::process::id()));
        let secrets = Arc::new(MemorySecrets::default());
        let store = Store::open(&path, secrets.clone()).await.unwrap();
        store.set_theme(Theme::Light).await.unwrap();
        drop(store);

        let reopened = Store::open(&path, secrets).await.unwrap();

        assert_eq!(reopened.theme().await.unwrap(), Theme::Light);
        for suffix in ["", "-wal", "-shm"] {
            let _ = std::fs::remove_file(format!("{}{suffix}", path.display()));
        }
    }
}
