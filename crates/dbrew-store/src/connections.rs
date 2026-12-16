use dbrew_core::{
    Connection, ConnectionConfig, ConnectionGroup, ConnectionInput, ConnectionSecrets, secret_names,
};

use crate::secrets::connection_secret_key;
use crate::{Store, StoreError};

type ConnectionRow = (
    String,
    Option<String>,
    Option<String>,
    String,
    Option<String>,
    String,
);

fn connection_from_row(row: ConnectionRow) -> Result<Connection, StoreError> {
    let (id, project_id, name, engine, environment, config) = row;
    let corrupt = |message: String| StoreError::CorruptConnection {
        id: id.clone(),
        message,
    };
    let engine = engine
        .parse()
        .map_err(|error| corrupt(format!("{error}")))?;
    let environment = environment
        .map(|value| value.parse())
        .transpose()
        .map_err(|error| corrupt(format!("{error}")))?;
    let config: ConnectionConfig =
        serde_json::from_str(&config).map_err(|error| corrupt(error.to_string()))?;
    Ok(Connection {
        id,
        project_id,
        name,
        engine,
        environment,
        config,
    })
}

fn clean_name(connection: &ConnectionInput) -> Option<&str> {
    connection
        .name
        .as_deref()
        .map(str::trim)
        .filter(|name| !name.is_empty())
}

fn config_json(connection: &ConnectionInput) -> Result<String, StoreError> {
    serde_json::to_string(&connection.config)
        .map_err(|error| StoreError::Serialize(error.to_string()))
}

fn stored_connection(id: String, connection: &ConnectionInput, name: Option<&str>) -> Connection {
    Connection {
        id,
        project_id: connection.project_id.clone(),
        name: name.map(str::to_owned),
        engine: connection.engine,
        environment: connection.environment,
        config: connection.config.clone(),
    }
}

impl Store {
    pub async fn list_connections(&self) -> Result<Vec<Connection>, StoreError> {
        let rows: Vec<ConnectionRow> = sqlx::query_as(
            "SELECT id, project_id, name, engine, environment, config \
             FROM connections ORDER BY position, rowid",
        )
        .fetch_all(&self.pool)
        .await?;
        rows.into_iter().map(connection_from_row).collect()
    }

    pub async fn create_connection(
        &self,
        connection: &ConnectionInput,
        secrets: ConnectionSecrets,
    ) -> Result<Connection, StoreError> {
        connection.validate()?;
        let name = clean_name(connection);
        let config = config_json(connection)?;

        let mut tx = self.pool.begin().await?;
        let id: String = sqlx::query_scalar(
            "INSERT INTO connections (id, project_id, position, name, engine, environment, config) \
             VALUES (lower(hex(randomblob(16))), ?1, \
                     (SELECT COALESCE(MAX(position), -1) + 1 FROM connections \
                      WHERE project_id IS ?1), \
                     ?2, ?3, ?4, ?5) \
             RETURNING id",
        )
        .bind(&connection.project_id)
        .bind(name)
        .bind(connection.engine.as_str())
        .bind(
            connection
                .environment
                .map(|environment| environment.as_str()),
        )
        .bind(config)
        .fetch_one(&mut *tx)
        .await?;

        if let Err(error) = self.save_connection_secrets(&id, connection, &secrets) {
            let _ = self.delete_connection_secrets(&id);
            return Err(error);
        }
        if let Err(error) = tx.commit().await {
            let _ = self.delete_connection_secrets(&id);
            return Err(error.into());
        }

        Ok(stored_connection(id, connection, name))
    }

    /// Saves new settings. A secret left empty keeps the saved one; one no longer used is removed.
    pub async fn update_connection(
        &self,
        id: &str,
        connection: &ConnectionInput,
        secrets: ConnectionSecrets,
    ) -> Result<Connection, StoreError> {
        connection.validate()?;
        let name = clean_name(connection);
        let config = config_json(connection)?;

        let mut tx = self.pool.begin().await?;
        let updated = sqlx::query(
            "UPDATE connections \
             SET position = CASE WHEN project_id IS ?1 THEN position ELSE \
                     (SELECT COALESCE(MAX(position), -1) + 1 FROM connections \
                      WHERE project_id IS ?1) END, \
                 project_id = ?1, name = ?2, engine = ?3, environment = ?4, config = ?5 \
             WHERE id = ?6",
        )
        .bind(&connection.project_id)
        .bind(name)
        .bind(connection.engine.as_str())
        .bind(
            connection
                .environment
                .map(|environment| environment.as_str()),
        )
        .bind(config)
        .bind(id)
        .execute(&mut *tx)
        .await?;
        if updated.rows_affected() == 0 {
            return Err(StoreError::ConnectionNotFound(id.to_owned()));
        }
        self.save_connection_secrets(id, connection, &secrets)?;
        tx.commit().await?;

        Ok(stored_connection(id.to_owned(), connection, name))
    }

    pub async fn delete_connection(&self, id: &str) -> Result<(), StoreError> {
        self.delete_connection_secrets(id)?;
        sqlx::query("DELETE FROM connections WHERE id = ?")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(())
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

    fn save_connection_secrets(
        &self,
        id: &str,
        connection: &ConnectionInput,
        secrets: &ConnectionSecrets,
    ) -> Result<(), StoreError> {
        let saved = connection.saved_secret_names();
        for name in secret_names() {
            let key = connection_secret_key(id, name);
            if !saved.contains(&name) {
                self.secrets.delete(&key)?;
            } else if let Some(secret) = secrets.get(name) {
                self.secrets.set(&key, secret)?;
            }
        }
        Ok(())
    }

    pub(crate) fn delete_connection_secrets(&self, id: &str) -> Result<(), StoreError> {
        for name in secret_names() {
            self.secrets.delete(&connection_secret_key(id, name))?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use dbrew_core::{
        ConnectionConfig, ConnectionGroup, ConnectionSecrets, Endpoint, Engine, Environment,
        FileEndpoint, ServerEndpoint, SshAuth, SshTunnel,
    };

    use crate::StoreError;
    use crate::secrets::connection_secret_key;
    use crate::tests::{new_connection, test_store};

    fn secrets() -> ConnectionSecrets {
        ConnectionSecrets {
            fields: [("password".to_owned(), "db-secret".to_owned())].into(),
            ssh_password: Some("ssh-secret".to_owned()),
            ssh_passphrase: None,
        }
    }

    #[tokio::test]
    async fn returns_the_created_connection_from_the_list() {
        let (store, _) = test_store().await;
        let mut input = new_connection(None);
        input.name = Some("  Shop Dev ".to_owned());
        input.environment = Some(Environment::Development);

        let created = store.create_connection(&input, secrets()).await.unwrap();

        assert_eq!(created.name.as_deref(), Some("Shop Dev"));
        assert_eq!(store.list_connections().await.unwrap(), [created]);
    }

    #[tokio::test]
    async fn stores_a_blank_name_as_no_name() {
        let (store, _) = test_store().await;
        let mut input = new_connection(None);
        input.name = Some("   ".to_owned());

        let created = store.create_connection(&input, secrets()).await.unwrap();

        assert_eq!(created.name, None);
    }

    #[tokio::test]
    async fn keeps_the_ssh_tunnel_settings() {
        let (store, _) = test_store().await;
        let mut input = new_connection(None);
        input.config.endpoint = Endpoint::Server(ServerEndpoint {
            host: "localhost".to_owned(),
            port: 5432,
            ssh: Some(SshTunnel {
                host: "bastion.example.com".to_owned(),
                port: 2222,
                username: "deploy".to_owned(),
                auth: SshAuth::PublicKey {
                    key_path: "~/.ssh/id_ed25519".to_owned(),
                },
                save_credentials: true,
            }),
        });

        store.create_connection(&input, secrets()).await.unwrap();

        assert_eq!(
            store.list_connections().await.unwrap()[0].config,
            input.config
        );
    }

    #[tokio::test]
    async fn saves_passwords_in_the_secret_store_not_in_the_database() {
        let (store, secrets_store) = test_store().await;

        let created = store
            .create_connection(&new_connection(None), secrets())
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
    async fn refuses_an_invalid_connection() {
        let (store, _) = test_store().await;
        let mut input = new_connection(None);
        input.engine = Engine::Sqlite;

        let error = store
            .create_connection(&input, secrets())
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
            saved_secrets: Vec::new(),
        };

        let created = store.create_connection(&input, secrets()).await.unwrap();

        assert_eq!(created.config, input.config);
    }

    #[tokio::test]
    async fn saves_new_settings_for_a_connection() {
        let (store, _) = test_store().await;
        let shop = store.create_project("Shop").await.unwrap();
        let created = store
            .create_connection(&new_connection(None), secrets())
            .await
            .unwrap();
        let mut input = new_connection(Some(&shop.id));
        input.name = Some("Shop Dev".to_owned());

        let updated = store
            .update_connection(&created.id, &input, ConnectionSecrets::default())
            .await
            .unwrap();

        assert_eq!(store.list_connections().await.unwrap(), [updated]);
    }

    #[tokio::test]
    async fn keeps_the_saved_password_when_none_is_given() {
        let (store, secrets_store) = test_store().await;
        let created = store
            .create_connection(&new_connection(None), secrets())
            .await
            .unwrap();

        store
            .update_connection(
                &created.id,
                &new_connection(None),
                ConnectionSecrets::default(),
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
            .create_connection(&new_connection(None), secrets())
            .await
            .unwrap();
        let mut input = new_connection(None);
        input.config.saved_secrets.clear();

        store
            .update_connection(&created.id, &input, secrets())
            .await
            .unwrap();

        let key = connection_secret_key(&created.id, "password");
        assert_eq!(secrets_store.get(&key), None);
    }

    #[tokio::test]
    async fn moves_an_edited_connection_to_the_end_of_its_new_project() {
        let (store, _) = test_store().await;
        let shop = store.create_project("Shop").await.unwrap();
        let existing = store
            .create_connection(&new_connection(Some(&shop.id)), secrets())
            .await
            .unwrap();
        let moved = store
            .create_connection(&new_connection(None), secrets())
            .await
            .unwrap();

        store
            .update_connection(&moved.id, &new_connection(Some(&shop.id)), secrets())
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
            .update_connection("missing", &new_connection(None), secrets())
            .await
            .unwrap_err();

        assert!(matches!(error, StoreError::ConnectionNotFound(id) if id == "missing"));
    }

    #[tokio::test]
    async fn deletes_the_connection_and_its_secrets() {
        let (store, secrets_store) = test_store().await;
        let created = store
            .create_connection(&new_connection(None), secrets())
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
            .create_connection(&new_connection(None), secrets())
            .await
            .unwrap();
        let second = store
            .create_connection(&new_connection(None), secrets())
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
            r#"{"endpoint":{"kind":"server","host":"db.shop.internal","port":5432,"ssh":{"host":"bastion","port":22,"username":"deploy","auth":{"method":"publicKey","keyPath":"~/.ssh/id_ed25519"},"saveCredentials":false}},"authMethod":"password","values":{"database":"shop","user":"readonly"},"savedSecrets":["password"]}"#,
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
