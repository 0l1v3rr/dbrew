use std::path::Path;
use std::str::FromStr;

use dbrew_core::Theme;
use sqlx::SqlitePool;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions};

static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!("./migrations");

const THEME_KEY: &str = "theme";

#[derive(Debug, thiserror::Error)]
pub enum StoreError {
    #[error("database error: {0}")]
    Database(#[from] sqlx::Error),
    #[error("could not update the database schema: {0}")]
    Migration(#[from] sqlx::migrate::MigrateError),
    #[error("stored setting {key} has an unknown value {value:?}")]
    InvalidSetting { key: &'static str, value: String },
}

#[derive(Debug, Clone)]
pub struct Store {
    pool: SqlitePool,
}

impl Store {
    pub async fn open(path: &Path) -> Result<Self, StoreError> {
        let options = SqliteConnectOptions::new()
            .filename(path)
            .create_if_missing(true)
            .journal_mode(SqliteJournalMode::Wal);
        Self::connect(options, 4).await
    }

    pub async fn in_memory() -> Result<Self, StoreError> {
        let options = SqliteConnectOptions::from_str("sqlite::memory:")?;
        Self::connect(options, 1).await
    }

    async fn connect(
        options: SqliteConnectOptions,
        max_connections: u32,
    ) -> Result<Self, StoreError> {
        let pool = SqlitePoolOptions::new()
            .max_connections(max_connections)
            .connect_with(options)
            .await?;
        MIGRATOR.run(&pool).await?;
        Ok(Self { pool })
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

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn defaults_to_the_dark_theme() {
        let store = Store::in_memory().await.unwrap();

        assert_eq!(store.theme().await.unwrap(), Theme::Dark);
    }

    #[tokio::test]
    async fn keeps_the_last_saved_theme() {
        let store = Store::in_memory().await.unwrap();

        store.set_theme(Theme::Light).await.unwrap();
        store.set_theme(Theme::System).await.unwrap();

        assert_eq!(store.theme().await.unwrap(), Theme::System);
    }

    #[tokio::test]
    async fn reports_an_unknown_stored_theme() {
        let store = Store::in_memory().await.unwrap();
        store.set_setting(THEME_KEY, "sepia").await.unwrap();

        let error = store.theme().await.unwrap_err();

        assert!(matches!(error, StoreError::InvalidSetting { value, .. } if value == "sepia"));
    }

    #[tokio::test]
    async fn persists_the_theme_in_a_file() {
        let path =
            std::env::temp_dir().join(format!("dbrew-store-test-{}.sqlite", std::process::id()));
        let store = Store::open(&path).await.unwrap();
        store.set_theme(Theme::Light).await.unwrap();
        drop(store);

        let reopened = Store::open(&path).await.unwrap();

        assert_eq!(reopened.theme().await.unwrap(), Theme::Light);
        for suffix in ["", "-wal", "-shm"] {
            let _ = std::fs::remove_file(format!("{}{suffix}", path.display()));
        }
    }
}
