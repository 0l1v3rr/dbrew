use std::collections::BTreeSet;

use dbrew_core::{
    AiAccess, Connection, ConnectionConfig, ConnectionGroup, ConnectionInput, ConnectionSecrets,
    Environment, FieldValue,
};
use sqlx::Sqlite;
use sqlx::query::Query;
use sqlx::sqlite::SqliteArguments;

use crate::secrets::connection_secret_key;
use crate::{Store, StoreError};

/// The key of the field that holds the database (D-030).
const DATABASE: &str = "database";

type SqliteQuery<'q> = Query<'q, Sqlite, SqliteArguments>;

#[derive(sqlx::FromRow)]
struct ConnectionRow {
    id: String,
    project_id: Option<String>,
    name: Option<String>,
    engine: String,
    environment: Option<String>,
    ai_access: String,
    config: String,
}

#[derive(sqlx::FromRow)]
pub(crate) struct StoredConfig {
    id: String,
    config: String,
}

fn corrupt(id: &str, source: impl Into<Box<dyn std::error::Error + Send + Sync>>) -> StoreError {
    StoreError::CorruptConnection {
        id: id.to_owned(),
        source: source.into(),
    }
}

fn parse_config(id: &str, config: &str) -> Result<ConnectionConfig, StoreError> {
    serde_json::from_str(config).map_err(|error| corrupt(id, error))
}

impl ConnectionRow {
    fn into_connection(self) -> Result<Connection, StoreError> {
        let engine = self
            .engine
            .parse()
            .map_err(|error| corrupt(&self.id, error))?;
        let environment = self
            .environment
            .as_deref()
            .map(str::parse::<Environment>)
            .transpose()
            .map_err(|error| corrupt(&self.id, error))?;
        let ai_access = self
            .ai_access
            .parse()
            .map_err(|error| corrupt(&self.id, error))?;
        let config = parse_config(&self.id, &self.config)?;
        Ok(Connection {
            id: self.id,
            project_id: self.project_id,
            name: self.name,
            engine,
            environment,
            ai_access,
            config,
        })
    }
}

impl StoredConfig {
    fn saved_secrets(&self) -> Result<BTreeSet<String>, StoreError> {
        Ok(parse_config(&self.id, &self.config)?.saved_secrets)
    }

    pub(crate) fn secret_keys(&self) -> Result<Vec<String>, StoreError> {
        Ok(secret_keys(&self.id, &self.saved_secrets()?))
    }
}

fn secret_keys<'a>(id: &str, names: impl IntoIterator<Item = &'a String>) -> Vec<String> {
    names
        .into_iter()
        .map(|name| connection_secret_key(id, name))
        .collect()
}

fn clean_name(connection: &ConnectionInput) -> Option<&str> {
    connection
        .name
        .as_deref()
        .map(str::trim)
        .filter(|name| !name.is_empty())
}

fn bind_columns<'q>(
    query: SqliteQuery<'q>,
    connection: &ConnectionInput,
) -> Result<SqliteQuery<'q>, StoreError> {
    let config = serde_json::to_string(&connection.config).map_err(StoreError::Serialize)?;
    Ok(query
        .bind(connection.project_id.as_deref())
        .bind(clean_name(connection))
        .bind(connection.engine.as_str())
        .bind(connection.environment.map(Environment::as_str))
        .bind(config)
        .bind(connection.ai_access.as_str()))
}

fn secrets_to_set(
    id: &str,
    connection: &ConnectionInput,
    secrets: &ConnectionSecrets,
) -> Vec<(String, String)> {
    connection
        .config
        .saved_secrets
        .iter()
        .filter_map(|name| {
            let secret = secrets.get(name)?;
            Some((connection_secret_key(id, name), secret.to_owned()))
        })
        .collect()
}

fn stored_connection(id: String, connection: &ConnectionInput) -> Connection {
    Connection {
        id,
        project_id: connection.project_id.clone(),
        name: clean_name(connection).map(str::to_owned),
        engine: connection.engine,
        environment: connection.environment,
        ai_access: connection.ai_access,
        config: connection.config.clone(),
    }
}

impl Store {
    pub async fn list_connections(&self) -> Result<Vec<Connection>, StoreError> {
        let rows: Vec<ConnectionRow> = sqlx::query_as(
            "SELECT id, project_id, name, engine, environment, ai_access, config \
             FROM connections ORDER BY position, rowid",
        )
        .fetch_all(&self.pool)
        .await?;
        rows.into_iter()
            .map(ConnectionRow::into_connection)
            .collect()
    }

    pub async fn connection(&self, id: &str) -> Result<Connection, StoreError> {
        let row: Option<ConnectionRow> = sqlx::query_as(
            "SELECT id, project_id, name, engine, environment, ai_access, config \
             FROM connections WHERE id = ?",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        row.ok_or_else(|| StoreError::ConnectionNotFound(id.to_owned()))?
            .into_connection()
    }

    /// The secrets to connect with: the given ones, plus the saved one for every name left empty.
    /// A connection that is not stored yet has no `id` and only the given secrets.
    pub async fn connection_secrets(
        &self,
        id: Option<&str>,
        config: &ConnectionConfig,
        given: ConnectionSecrets,
    ) -> Result<ConnectionSecrets, StoreError> {
        let Some(id) = id else {
            return Ok(given);
        };
        let missing = config
            .saved_secrets
            .iter()
            .filter(|name| given.get(name).is_none())
            .map(|name| (name.clone(), connection_secret_key(id, name)))
            .collect();
        let mut secrets = given;
        secrets.0.extend(self.get_secrets(missing).await?);
        Ok(secrets)
    }

    pub async fn set_connection_ai_access(
        &self,
        id: &str,
        access: AiAccess,
    ) -> Result<(), StoreError> {
        let updated = sqlx::query("UPDATE connections SET ai_access = ? WHERE id = ?")
            .bind(access.as_str())
            .bind(id)
            .execute(&self.pool)
            .await?;
        if updated.rows_affected() == 0 {
            return Err(StoreError::ConnectionNotFound(id.to_owned()));
        }
        Ok(())
    }

    /// Remembers whether the connection is open, for Reconnect at the next start.
    pub async fn set_connection_open(&self, id: &str, open: bool) -> Result<(), StoreError> {
        sqlx::query("UPDATE connections SET is_open = ? WHERE id = ?")
            .bind(open)
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// The connections to open at startup: the ones left open last time while Reconnect is on.
    /// With Reconnect off nothing is opened, so nothing stays marked as open either.
    pub async fn connections_to_reconnect(&self) -> Result<Vec<String>, StoreError> {
        if self.reconnect().await? {
            let ids = sqlx::query_scalar(
                "SELECT id FROM connections WHERE is_open = 1 ORDER BY position, rowid",
            )
            .fetch_all(&self.pool)
            .await?;
            return Ok(ids);
        }
        sqlx::query("UPDATE connections SET is_open = 0")
            .execute(&self.pool)
            .await?;
        Ok(Vec::new())
    }

    pub async fn create_connection(
        &self,
        connection: &ConnectionInput,
        secrets: &ConnectionSecrets,
    ) -> Result<Connection, StoreError> {
        connection.validate()?;
        let id: String = sqlx::query_scalar("SELECT lower(hex(randomblob(16)))")
            .fetch_one(&self.pool)
            .await?;
        let insert = bind_columns(
            sqlx::query(concat!(
                "INSERT INTO connections \
                 (project_id, name, engine, environment, config, ai_access, id, position) \
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ",
                next_position!("connections WHERE project_id IS ?1"),
                ")"
            )),
            connection,
        )?
        .bind(&id);

        let saved = secrets_to_set(&id, connection, secrets);
        let cleanup = saved.iter().map(|(key, _)| key.clone()).collect();
        let result = async {
            self.set_secrets(saved).await?;
            insert.execute(&self.pool).await?;
            Ok(())
        }
        .await;
        if let Err(error) = result {
            let _ = self.delete_secrets(cleanup).await;
            return Err(error);
        }

        Ok(stored_connection(id, connection))
    }

    /// Adds a connection to another database on the server of this one, right below it: the same
    /// settings and saved secrets, named by the database.
    pub async fn add_database_connection(
        &self,
        id: &str,
        database: &str,
    ) -> Result<Connection, StoreError> {
        let original = self.connection(id).await?;
        let secrets = self
            .connection_secrets(Some(id), &original.config, ConnectionSecrets::default())
            .await?;
        let mut config = original.config;
        config
            .values
            .insert(DATABASE.to_owned(), FieldValue::Text(database.to_owned()));
        config
            .saved_secrets
            .retain(|name| secrets.get(name).is_some());
        let added = self
            .create_connection(
                &ConnectionInput {
                    project_id: original.project_id,
                    name: None,
                    engine: original.engine,
                    environment: original.environment,
                    ai_access: original.ai_access,
                    config,
                },
                &secrets,
            )
            .await?;

        let mut order: Vec<String> = self
            .list_connections()
            .await?
            .into_iter()
            .filter(|entry| entry.project_id == added.project_id && entry.id != added.id)
            .map(|entry| entry.id)
            .collect();
        let below = order
            .iter()
            .position(|entry| entry == id)
            .map_or(order.len(), |position| position + 1);
        order.insert(below, added.id.clone());
        self.arrange_connections(&[ConnectionGroup {
            project_id: added.project_id.clone(),
            connection_ids: order,
        }])
        .await?;
        Ok(added)
    }

    /// A secret left empty keeps the saved one; one no longer saved is removed.
    pub async fn update_connection(
        &self,
        id: &str,
        connection: &ConnectionInput,
        secrets: &ConnectionSecrets,
    ) -> Result<Connection, StoreError> {
        connection.validate()?;
        let update = bind_columns(
            sqlx::query(concat!(
                "UPDATE connections \
                 SET position = CASE WHEN project_id IS ?1 THEN position ELSE ",
                next_position!("connections WHERE project_id IS ?1"),
                " END, project_id = ?1, name = ?2, engine = ?3, environment = ?4, config = ?5, \
                 ai_access = ?6 WHERE id = ?7"
            )),
            connection,
        )?
        .bind(id);
        let old = self.stored_config(id).await?.saved_secrets()?;
        let new = &connection.config.saved_secrets;

        let result = async {
            self.set_secrets(secrets_to_set(id, connection, secrets))
                .await?;
            if update.execute(&self.pool).await?.rows_affected() == 0 {
                return Err(StoreError::ConnectionNotFound(id.to_owned()));
            }
            Ok(())
        }
        .await;
        if let Err(error) = result {
            let _ = self
                .delete_secrets(secret_keys(id, new.difference(&old)))
                .await;
            return Err(error);
        }
        self.delete_secrets(secret_keys(id, old.difference(new)))
            .await?;

        Ok(stored_connection(id.to_owned(), connection))
    }

    pub async fn delete_connection(&self, id: &str) -> Result<(), StoreError> {
        let mut tx = self.pool.begin().await?;
        let deleted: Option<StoredConfig> =
            sqlx::query_as("DELETE FROM connections WHERE id = ? RETURNING id, config")
                .bind(id)
                .fetch_optional(&mut *tx)
                .await?;
        let keys = deleted
            .map(|row| row.secret_keys())
            .transpose()?
            .unwrap_or_default();
        tx.commit().await?;
        self.delete_secrets(keys).await
    }

    /// Puts every listed connection into its group, in the listed order.
    pub async fn arrange_connections(&self, groups: &[ConnectionGroup]) -> Result<(), StoreError> {
        let mut tx = self.pool.begin().await?;
        for group in groups {
            for (position, id) in (0_i64..).zip(&group.connection_ids) {
                sqlx::query("UPDATE connections SET project_id = ?, position = ? WHERE id = ?")
                    .bind(&group.project_id)
                    .bind(position)
                    .bind(id)
                    .execute(&mut *tx)
                    .await?;
            }
        }
        tx.commit().await?;
        Ok(())
    }

    async fn stored_config(&self, id: &str) -> Result<StoredConfig, StoreError> {
        sqlx::query_as("SELECT id, config FROM connections WHERE id = ?")
            .bind(id)
            .fetch_optional(&self.pool)
            .await?
            .ok_or_else(|| StoreError::ConnectionNotFound(id.to_owned()))
    }
}

#[cfg(test)]
mod tests {
    use std::collections::{BTreeMap, BTreeSet};

    use dbrew_core::{
        ConnectionConfig, ConnectionGroup, ConnectionInput, ConnectionSecrets, Endpoint, Engine,
        Environment, FieldValue, FileEndpoint, SSH_PASSPHRASE, SSH_PASSWORD, ServerEndpoint,
        SshAuth, SshTunnel,
    };

    use crate::secrets::connection_secret_key;
    use crate::tests::{locked_store, new_connection, test_store};
    use crate::{SecretStore, StoreError};

    fn secrets() -> ConnectionSecrets {
        ConnectionSecrets(
            [
                ("password".to_owned(), "db-secret".to_owned()),
                (SSH_PASSWORD.to_owned(), "ssh-secret".to_owned()),
                (SSH_PASSPHRASE.to_owned(), "key-secret".to_owned()),
            ]
            .into(),
        )
    }

    fn through_ssh(auth: SshAuth, saved: &[&str]) -> ConnectionInput {
        let mut input = new_connection(None);
        input.config.endpoint = Endpoint::Server(ServerEndpoint {
            host: "localhost".to_owned(),
            port: 5432,
            ssh: Some(SshTunnel {
                host: "bastion.example.com".to_owned(),
                port: 22,
                username: "deploy".to_owned(),
                auth,
            }),
        });
        input.config.saved_secrets = saved.iter().map(|&name| name.to_owned()).collect();
        input
    }

    fn ssh_key() -> SshAuth {
        SshAuth::PublicKey {
            key_path: "~/.ssh/id_ed25519".to_owned(),
        }
    }

    #[tokio::test]
    async fn returns_the_created_connection_from_the_list() {
        let (store, _) = test_store().await;
        let mut input = new_connection(None);
        input.name = Some("  Shop Dev ".to_owned());
        input.environment = Some(Environment::Development);

        let created = store.create_connection(&input, &secrets()).await.unwrap();

        assert_eq!(created.name.as_deref(), Some("Shop Dev"));
        assert_eq!(store.list_connections().await.unwrap(), [created]);
    }

    #[tokio::test]
    async fn adds_a_connection_to_another_database_right_below_with_its_secrets() {
        let (store, secrets_store) = test_store().await;
        let shop = store.create_project("Shop").await.unwrap();
        let mut input = through_ssh(ssh_key(), &["password", SSH_PASSPHRASE]);
        input.project_id = Some(shop.id);
        input.name = Some("Shop Prod".to_owned());
        input.environment = Some(Environment::Production);
        let original = store.create_connection(&input, &secrets()).await.unwrap();
        let last = store.create_connection(&input, &secrets()).await.unwrap();

        let added = store
            .add_database_connection(&original.id, "analytics")
            .await
            .unwrap();

        let mut expected = original.clone();
        expected.id = added.id.clone();
        expected.name = None;
        expected.config.values.insert(
            "database".to_owned(),
            FieldValue::Text("analytics".to_owned()),
        );
        assert_eq!(added, expected);
        assert_eq!(
            store.list_connections().await.unwrap(),
            [original, expected, last]
        );
        for (name, secret) in [("password", "db-secret"), (SSH_PASSPHRASE, "key-secret")] {
            let key = connection_secret_key(&added.id, name);
            assert_eq!(secrets_store.get(&key).as_deref(), Some(secret));
        }
    }

    #[tokio::test]
    async fn does_not_claim_a_secret_the_keychain_lost() {
        let (store, _) = test_store().await;
        let original = store
            .create_connection(&new_connection(None), &ConnectionSecrets::default())
            .await
            .unwrap();

        let added = store
            .add_database_connection(&original.id, "analytics")
            .await
            .unwrap();

        assert!(added.config.saved_secrets.is_empty());
    }

    #[tokio::test]
    async fn stores_a_blank_name_as_no_name() {
        let (store, _) = test_store().await;
        let mut input = new_connection(None);
        input.name = Some("   ".to_owned());

        let created = store.create_connection(&input, &secrets()).await.unwrap();

        assert_eq!(created.name, None);
    }

    #[tokio::test]
    async fn keeps_the_ssh_tunnel_settings() {
        let (store, _) = test_store().await;
        let input = through_ssh(ssh_key(), &["password", SSH_PASSPHRASE]);

        store.create_connection(&input, &secrets()).await.unwrap();

        assert_eq!(
            store.list_connections().await.unwrap()[0].config,
            input.config
        );
    }

    #[tokio::test]
    async fn saves_passwords_in_the_secret_store_not_in_the_database() {
        let (store, secrets_store) = test_store().await;

        let created = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();

        let key = connection_secret_key(&created.id, "password");
        assert_eq!(secrets_store.get(&key).as_deref(), Some("db-secret"));
        let configs: Vec<String> = sqlx::query_scalar("SELECT config FROM connections")
            .fetch_all(&store.pool)
            .await
            .unwrap();
        assert!(configs.iter().all(|config| !config.contains("db-secret")));
    }

    #[tokio::test]
    async fn saves_only_the_secrets_the_connection_saves() {
        let (store, secrets_store) = test_store().await;

        let created = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();

        let key = connection_secret_key(&created.id, SSH_PASSWORD);
        assert_eq!(secrets_store.get(&key), None);
    }

    #[tokio::test]
    async fn creates_no_connection_when_the_keychain_fails() {
        let store = locked_store().await;

        let error = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap_err();

        assert!(matches!(error, StoreError::Secret(_)));
        assert!(store.list_connections().await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn refuses_an_invalid_connection() {
        let (store, _) = test_store().await;
        let mut input = new_connection(None);
        input.engine = Engine::Sqlite;

        let error = store
            .create_connection(&input, &secrets())
            .await
            .unwrap_err();

        assert!(matches!(error, StoreError::InvalidConnection(_)));
    }

    #[tokio::test]
    async fn stores_file_connections() {
        let (store, _) = test_store().await;
        let mut input = new_connection(None);
        input.engine = Engine::Sqlite;
        input.config = ConnectionConfig {
            endpoint: Endpoint::File(FileEndpoint {
                path: "/tmp/blog.sqlite".to_owned(),
            }),
            auth_method: None,
            values: BTreeMap::new(),
            saved_secrets: BTreeSet::new(),
        };

        let created = store.create_connection(&input, &secrets()).await.unwrap();

        assert_eq!(created.config, input.config);
    }

    #[tokio::test]
    async fn saves_new_settings_for_a_connection() {
        let (store, _) = test_store().await;
        let shop = store.create_project("Shop").await.unwrap();
        let created = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();
        let mut input = new_connection(Some(&shop.id));
        input.name = Some("Shop Dev".to_owned());

        let updated = store
            .update_connection(&created.id, &input, &ConnectionSecrets::default())
            .await
            .unwrap();

        assert_eq!(store.list_connections().await.unwrap(), [updated]);
    }

    #[tokio::test]
    async fn keeps_the_saved_password_when_none_is_given() {
        let (store, secrets_store) = test_store().await;
        let created = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();

        store
            .update_connection(
                &created.id,
                &new_connection(None),
                &ConnectionSecrets::default(),
            )
            .await
            .unwrap();

        let key = connection_secret_key(&created.id, "password");
        assert_eq!(secrets_store.get(&key).as_deref(), Some("db-secret"));
    }

    #[tokio::test]
    async fn removes_the_saved_password_when_saving_is_turned_off() {
        let (store, secrets_store) = test_store().await;
        let created = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();
        let mut input = new_connection(None);
        input.config.saved_secrets.clear();

        store
            .update_connection(&created.id, &input, &secrets())
            .await
            .unwrap();

        let key = connection_secret_key(&created.id, "password");
        assert_eq!(secrets_store.get(&key), None);
    }

    #[tokio::test]
    async fn removes_the_ssh_password_when_the_tunnel_switches_to_a_key() {
        let (store, secrets_store) = test_store().await;
        let created = store
            .create_connection(&through_ssh(SshAuth::Password, &[SSH_PASSWORD]), &secrets())
            .await
            .unwrap();

        store
            .update_connection(
                &created.id,
                &through_ssh(ssh_key(), &[SSH_PASSPHRASE]),
                &secrets(),
            )
            .await
            .unwrap();

        let saved = |name| secrets_store.get(&connection_secret_key(&created.id, name));
        assert_eq!(
            (saved(SSH_PASSWORD), saved(SSH_PASSPHRASE).as_deref()),
            (None, Some("key-secret"))
        );
    }

    #[tokio::test]
    async fn leaves_secrets_the_connection_did_not_save_alone() {
        let (store, secrets_store) = test_store().await;
        let created = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();
        let other = connection_secret_key(&created.id, SSH_PASSWORD);
        secrets_store.set(&other, "kept").unwrap();

        store
            .update_connection(&created.id, &new_connection(None), &secrets())
            .await
            .unwrap();
        store.delete_connection(&created.id).await.unwrap();

        assert_eq!(secrets_store.get(&other).as_deref(), Some("kept"));
    }

    #[tokio::test]
    async fn moves_an_edited_connection_to_the_end_of_its_new_project() {
        let (store, _) = test_store().await;
        let shop = store.create_project("Shop").await.unwrap();
        let existing = store
            .create_connection(&new_connection(Some(&shop.id)), &secrets())
            .await
            .unwrap();
        let moved = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();

        store
            .update_connection(&moved.id, &new_connection(Some(&shop.id)), &secrets())
            .await
            .unwrap();

        let ids: Vec<_> = store
            .list_connections()
            .await
            .unwrap()
            .into_iter()
            .map(|connection| connection.id)
            .collect();
        assert_eq!(ids, [existing.id, moved.id]);
    }

    #[tokio::test]
    async fn reports_an_unknown_connection_on_update() {
        let (store, _) = test_store().await;

        let error = store
            .update_connection("missing", &new_connection(None), &secrets())
            .await
            .unwrap_err();

        assert!(matches!(error, StoreError::ConnectionNotFound(id) if id == "missing"));
    }

    #[tokio::test]
    async fn deletes_the_connection_and_its_secrets() {
        let (store, secrets_store) = test_store().await;
        let created = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();

        store.delete_connection(&created.id).await.unwrap();

        assert!(store.list_connections().await.unwrap().is_empty());
        let key = connection_secret_key(&created.id, "password");
        assert_eq!(secrets_store.get(&key), None);
    }

    #[tokio::test]
    async fn arranges_connections_into_groups_in_order() {
        let (store, _) = test_store().await;
        let shop = store.create_project("Shop").await.unwrap();
        let first = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();
        let second = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();

        store
            .arrange_connections(&[ConnectionGroup {
                project_id: Some(shop.id.clone()),
                connection_ids: vec![second.id.clone(), first.id.clone()],
            }])
            .await
            .unwrap();

        let listed: Vec<_> = store
            .list_connections()
            .await
            .unwrap()
            .into_iter()
            .map(|connection| (connection.id, connection.project_id))
            .collect();
        assert_eq!(
            listed,
            [
                (second.id, Some(shop.id.clone())),
                (first.id, Some(shop.id))
            ]
        );
    }

    #[tokio::test]
    async fn reads_connections_saved_in_the_first_stored_format() {
        let (store, _) = test_store().await;
        // Rows in the format of the first release. Never change this test: old rows must keep
        // loading (D-028).
        sqlx::query(
            "INSERT INTO connections (id, project_id, position, name, engine, environment, config) \
             VALUES ('a', NULL, 0, 'Shop', 'postgres', 'production', ?), \
                    ('b', NULL, 1, NULL, 'sqlite', NULL, ?), \
                    ('c', NULL, 2, NULL, 'redis', NULL, ?)",
        )
        .bind(
            r#"{"endpoint":{"kind":"server","host":"db.shop.internal","port":5432,"ssh":{"host":"bastion","port":22,"username":"deploy","auth":{"method":"publicKey","keyPath":"~/.ssh/id_ed25519"}}},"authMethod":"password","values":{"database":"shop","user":"readonly"},"savedSecrets":["password"]}"#,
        )
        .bind(r#"{"endpoint":{"kind":"file","path":"/data/blog.sqlite"},"authMethod":null,"values":{},"savedSecrets":[]}"#)
        .bind(r#"{"endpoint":{"kind":"server","host":"cache.internal","port":6379,"ssh":null},"authMethod":"password","values":{"database":2},"savedSecrets":[]}"#)
        .execute(&store.pool)
        .await
        .unwrap();

        let connections = store.list_connections().await.unwrap();

        assert_eq!(connections.len(), 3);
    }

    #[tokio::test]
    async fn rewrites_connections_saved_before_the_engine_specs() {
        let (store, _) = test_store().await;
        sqlx::query(
            "INSERT INTO connections (id, position, engine, config) \
             VALUES ('a', 0, 'postgres', ?), ('b', 1, 'sqlite', ?), ('c', 2, 'redis', ?)",
        )
        .bind(r#"{"kind":"server","host":"localhost","port":5432,"database":"postgres","username":"postgres","savePassword":true,"ssh":{"host":"bastion","port":22,"username":"deploy","auth":{"method":"publicKey","keyPath":"~/.ssh/id_ed25519"},"saveCredentials":true}}"#)
        .bind(r#"{"kind":"file","path":"/data/blog.sqlite"}"#)
        .bind(r#"{"kind":"server","host":"cache.internal","port":6379,"database":"2","username":"","savePassword":false,"ssh":null}"#)
        .execute(&store.pool)
        .await
        .unwrap();

        sqlx::query(include_str!(
            "../migrations/0003_spec_connection_config.sql"
        ))
        .execute(&store.pool)
        .await
        .unwrap();

        let configs: Vec<serde_json::Value> = store
            .list_connections()
            .await
            .unwrap()
            .into_iter()
            .map(|connection| serde_json::to_value(connection.config).unwrap())
            .collect();
        assert_eq!(
            configs,
            [
                serde_json::json!({
                    "endpoint": {
                        "kind": "server",
                        "host": "localhost",
                        "port": 5432,
                        "ssh": {
                            "host": "bastion",
                            "port": 22,
                            "username": "deploy",
                            "auth": { "method": "publicKey", "keyPath": "~/.ssh/id_ed25519" }
                        }
                    },
                    "authMethod": "password",
                    "values": { "database": "postgres", "user": "postgres" },
                    "savedSecrets": ["password", "ssh-passphrase"]
                }),
                serde_json::json!({
                    "endpoint": { "kind": "file", "path": "/data/blog.sqlite" },
                    "authMethod": null,
                    "values": {},
                    "savedSecrets": []
                }),
                serde_json::json!({
                    "endpoint": {
                        "kind": "server",
                        "host": "cache.internal",
                        "port": 6379,
                        "ssh": null
                    },
                    "authMethod": "password",
                    "values": { "database": 2, "user": "" },
                    "savedSecrets": []
                }),
            ]
        );
    }

    #[tokio::test]
    async fn reads_one_connection_by_its_id() {
        let (store, _) = test_store().await;
        let created = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();

        let found = store.connection(&created.id).await.unwrap();

        assert_eq!(found, created);
    }

    #[tokio::test]
    async fn reports_an_unknown_connection_when_reading_one() {
        let (store, _) = test_store().await;

        let error = store.connection("missing").await.unwrap_err();

        assert!(matches!(error, StoreError::ConnectionNotFound(id) if id == "missing"));
    }

    #[tokio::test]
    async fn connects_with_the_saved_password_when_none_is_given() {
        let (store, _) = test_store().await;
        let created = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();

        let found = store
            .connection_secrets(
                Some(&created.id),
                &created.config,
                ConnectionSecrets::default(),
            )
            .await
            .unwrap();

        assert_eq!(found.get("password"), Some("db-secret"));
    }

    #[tokio::test]
    async fn prefers_a_given_password_over_the_saved_one() {
        let (store, _) = test_store().await;
        let created = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();
        let given = ConnectionSecrets([("password".to_owned(), "typed".to_owned())].into());

        let found = store
            .connection_secrets(Some(&created.id), &created.config, given)
            .await
            .unwrap();

        assert_eq!(found.get("password"), Some("typed"));
    }

    #[tokio::test]
    async fn reads_no_saved_secrets_for_a_connection_that_is_not_stored() {
        let store = locked_store().await;

        let found = store
            .connection_secrets(None, &new_connection(None).config, secrets())
            .await
            .unwrap();

        assert_eq!(found.get("password"), Some("db-secret"));
    }

    #[tokio::test]
    async fn reconnects_to_the_open_connections_when_reconnect_is_on() {
        let (store, _) = test_store().await;
        let open = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();
        let closed = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();
        store.set_reconnect(true).await.unwrap();
        store.set_connection_open(&open.id, true).await.unwrap();
        store.set_connection_open(&closed.id, true).await.unwrap();
        store.set_connection_open(&closed.id, false).await.unwrap();

        let ids = store.connections_to_reconnect().await.unwrap();

        assert_eq!(ids, [open.id]);
    }

    #[tokio::test]
    async fn forgets_the_open_connections_when_reconnect_is_off() {
        let (store, _) = test_store().await;
        let open = store
            .create_connection(&new_connection(None), &secrets())
            .await
            .unwrap();
        store.set_connection_open(&open.id, true).await.unwrap();

        let while_off = store.connections_to_reconnect().await.unwrap();
        store.set_reconnect(true).await.unwrap();
        let after_turning_on = store.connections_to_reconnect().await.unwrap();

        assert_eq!((while_off, after_turning_on), (vec![], vec![]));
    }

    #[tokio::test]
    async fn reports_a_connection_it_cannot_read() {
        let (store, _) = test_store().await;
        sqlx::query(
            "INSERT INTO connections (id, position, engine, config) \
             VALUES ('a', 0, 'oracle', '{}')",
        )
        .execute(&store.pool)
        .await
        .unwrap();

        let error = store.list_connections().await.unwrap_err();

        assert!(matches!(error, StoreError::CorruptConnection { id, .. } if id == "a"));
    }
}
