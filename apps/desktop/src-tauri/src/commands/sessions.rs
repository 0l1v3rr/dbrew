use dbrew_core::{
    AccessGrid, ConnectionConfig, ConnectionInput, ConnectionSecrets, ConnectionTest,
    DatabaseOptions, Field, ForeignKey, KeyChange, KeyPage, KeyQuery, KeyValue, QueryResult,
    RowChange, SchemaNode, SchemaObjects, SchemaStructure, StructureChange, TableDetails,
    TablePage, TableQuery, TableStructure, UserList,
};
use dbrew_drivers::{DriverError, Sessions};
use dbrew_store::Store;
use serde::Serialize;
use specta::Type;
use tauri::State;

use crate::commands::error::CommandError;

/// The key an SSH server shows that the user has not trusted yet. `changed` means an earlier,
/// different key was trusted for this server.
#[derive(Debug, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct HostKey {
    host: String,
    port: u16,
    fingerprint: String,
    changed: bool,
}

#[derive(Debug, Serialize, Type)]
#[serde(
    tag = "status",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum OpenOutcome {
    Connected,
    /// The connection has secrets that are not saved: ask for them and open it again.
    SecretsNeeded {
        fields: Vec<Field>,
    },
    /// Ask whether to trust the SSH server, then open it again with the fingerprint.
    HostKeyNeeded {
        host_key: HostKey,
    },
}

#[derive(Debug, Serialize, Type)]
#[serde(
    tag = "status",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum TestOutcome {
    Passed { test: ConnectionTest },
    SecretsNeeded { fields: Vec<Field> },
    HostKeyNeeded { host_key: HostKey },
}

/// Runs `connect` with the SSH host key the user trusts: the one just accepted in the dialog, or
/// the stored one. An accepted key is stored only after the connection worked with it.
async fn with_host_key<T>(
    store: &Store,
    config: &ConnectionConfig,
    accepted: Option<String>,
    connect: impl AsyncFnOnce(Option<&str>) -> Result<T, DriverError>,
) -> Result<Result<T, HostKey>, CommandError> {
    let Some(ssh) = config.ssh() else {
        return Ok(Ok(connect(None).await?));
    };
    let stored = store.ssh_host_key(&ssh.host, ssh.port).await?;
    match connect(accepted.as_deref().or(stored.as_deref())).await {
        Ok(connected) => {
            if let Some(fingerprint) = &accepted {
                store
                    .trust_ssh_host(&ssh.host, ssh.port, fingerprint)
                    .await?;
            }
            Ok(Ok(connected))
        }
        Err(DriverError::UnknownHostKey { fingerprint }) => Ok(Err(HostKey {
            host: ssh.host.clone(),
            port: ssh.port,
            fingerprint,
            changed: stored.is_some(),
        })),
        Err(error) => Err(error.into()),
    }
}

/// Tests the settings as they are in the dialog. `id` is the connection being edited: a secret
/// left empty then falls back to the saved one. With `ask`, secrets that are not saved are asked
/// for first.
#[tauri::command]
pub async fn test_connection(
    store: State<'_, Store>,
    id: Option<String>,
    connection: ConnectionInput,
    secrets: ConnectionSecrets,
    ask: bool,
    trusted_host_key: Option<String>,
) -> Result<TestOutcome, CommandError> {
    connection.validate()?;
    let fields = dbrew_drivers::secrets_to_ask(connection.engine, &connection.config);
    if ask && !fields.is_empty() {
        return Ok(TestOutcome::SecretsNeeded { fields });
    }
    let secrets = store
        .connection_secrets(id.as_deref(), &connection.config, secrets)
        .await?;
    let tested = with_host_key(
        &store,
        &connection.config,
        trusted_host_key,
        async |known_host| {
            dbrew_drivers::test(connection.engine, &connection.config, &secrets, known_host).await
        },
    )
    .await?;
    Ok(match tested {
        Ok(test) => TestOutcome::Passed { test },
        Err(host_key) => TestOutcome::HostKeyNeeded { host_key },
    })
}

#[tauri::command]
pub async fn open_connection(
    store: State<'_, Store>,
    sessions: State<'_, Sessions>,
    id: String,
    secrets: Option<ConnectionSecrets>,
    trusted_host_key: Option<String>,
) -> Result<OpenOutcome, CommandError> {
    let connection = store.connection(&id).await?;
    let fields = dbrew_drivers::secrets_to_ask(connection.engine, &connection.config);
    if secrets.is_none() && !fields.is_empty() {
        return Ok(OpenOutcome::SecretsNeeded { fields });
    }
    let secrets = store
        .connection_secrets(Some(&id), &connection.config, secrets.unwrap_or_default())
        .await?;
    let opened = with_host_key(
        &store,
        &connection.config,
        trusted_host_key,
        async |known_host| sessions.open(&connection, &secrets, known_host).await,
    )
    .await?;
    if let Err(host_key) = opened {
        return Ok(OpenOutcome::HostKeyNeeded { host_key });
    }
    store.set_connection_open(&id, true).await?;
    Ok(OpenOutcome::Connected)
}

#[tauri::command]
pub async fn close_connection(
    store: State<'_, Store>,
    sessions: State<'_, Sessions>,
    id: String,
) -> Result<(), CommandError> {
    sessions.close(&id).await;
    Ok(store.set_connection_open(&id, false).await?)
}

#[tauri::command]
pub async fn load_schema(
    sessions: State<'_, Sessions>,
    id: String,
) -> Result<Vec<SchemaNode>, CommandError> {
    Ok(sessions.schema(&id).await?)
}

#[tauri::command]
pub async fn load_foreign_keys(
    sessions: State<'_, Sessions>,
    id: String,
) -> Result<Vec<ForeignKey>, CommandError> {
    Ok(sessions.foreign_keys(&id).await?)
}

#[tauri::command]
pub async fn load_table_details(
    sessions: State<'_, Sessions>,
    id: String,
) -> Result<Vec<TableDetails>, CommandError> {
    Ok(sessions.table_details(&id).await?)
}

#[tauri::command]
pub async fn load_schema_structure(
    sessions: State<'_, Sessions>,
    id: String,
    schema: String,
) -> Result<SchemaStructure, CommandError> {
    Ok(sessions.schema_structure(&id, &schema).await?)
}

#[tauri::command]
pub async fn load_schema_objects(
    sessions: State<'_, Sessions>,
    id: String,
    schema: String,
) -> Result<SchemaObjects, CommandError> {
    Ok(sessions.schema_objects(&id, &schema).await?)
}

#[tauri::command]
pub async fn load_table_structure(
    sessions: State<'_, Sessions>,
    id: String,
    table: String,
) -> Result<TableStructure, CommandError> {
    Ok(sessions.table_structure(&id, &table).await?)
}

#[tauri::command]
pub async fn load_database_options(
    sessions: State<'_, Sessions>,
    id: String,
) -> Result<DatabaseOptions, CommandError> {
    Ok(sessions.database_options(&id).await?)
}

/// Adds a connection to a database that was just created on the server of this one and gives back
/// its id, or nothing when this connection shows the new database itself.
#[tauri::command]
pub async fn add_database_connection(
    store: State<'_, Store>,
    sessions: State<'_, Sessions>,
    id: String,
    database: String,
) -> Result<Option<String>, CommandError> {
    if sessions.database_options(&id).await?.shows_every_database {
        return Ok(None);
    }
    Ok(Some(
        store.add_database_connection(&id, &database).await?.id,
    ))
}

#[tauri::command]
pub async fn load_users(
    sessions: State<'_, Sessions>,
    id: String,
) -> Result<UserList, CommandError> {
    Ok(sessions.users(&id).await?)
}

#[tauri::command]
pub async fn load_table_access(
    sessions: State<'_, Sessions>,
    id: String,
    table: String,
) -> Result<AccessGrid, CommandError> {
    Ok(sessions.table_access(&id, &table).await?)
}

#[tauri::command]
pub async fn load_user_access(
    sessions: State<'_, Sessions>,
    id: String,
    user: String,
    schema: String,
) -> Result<AccessGrid, CommandError> {
    Ok(sessions.user_access(&id, &user, &schema).await?)
}

/// Runs a change with a password, which `structure_change_sql` masks in the SQL it shows.
#[tauri::command]
pub async fn run_password_change(
    sessions: State<'_, Sessions>,
    id: String,
    run_id: String,
    change: StructureChange,
    sql: String,
) -> Result<QueryResult, CommandError> {
    Ok(sessions.run_change(&id, &run_id, &change, &sql).await?)
}

/// The SQL of a change to the structure, for the user to read. `run_query` runs it.
#[tauri::command]
pub async fn structure_change_sql(
    sessions: State<'_, Sessions>,
    id: String,
    change: StructureChange,
) -> Result<String, CommandError> {
    Ok(sessions.structure_sql(&id, &change).await?)
}

#[tauri::command]
pub async fn load_table(
    sessions: State<'_, Sessions>,
    id: String,
    table: String,
    query: TableQuery,
) -> Result<TablePage, CommandError> {
    Ok(sessions.table_page(&id, &table, &query).await?)
}

/// One page of the keys of a key-value database.
#[tauri::command]
pub async fn load_keys(
    sessions: State<'_, Sessions>,
    id: String,
    query: KeyQuery,
) -> Result<KeyPage, CommandError> {
    Ok(sessions.key_page(&id, &query).await?)
}

/// The type and lifetime of a key and one page of its content.
#[tauri::command]
pub async fn load_key(
    sessions: State<'_, Sessions>,
    id: String,
    key: String,
    cursor: Option<String>,
) -> Result<KeyValue, CommandError> {
    Ok(sessions.key_value(&id, &key, cursor.as_deref()).await?)
}

/// The commands of a change to a key, for the user to read. `change_key` runs them.
#[tauri::command]
pub async fn key_change_commands(
    sessions: State<'_, Sessions>,
    id: String,
    change: KeyChange,
) -> Result<String, CommandError> {
    Ok(sessions.key_change_commands(&id, &change).await?)
}

#[tauri::command]
pub async fn change_key(
    sessions: State<'_, Sessions>,
    id: String,
    change: KeyChange,
    shown: String,
) -> Result<(), CommandError> {
    Ok(sessions.change_key(&id, &change, &shown).await?)
}

/// Every row the filter leaves, counted. `stop_query` stops it by `run_id`.
#[tauri::command]
pub async fn count_rows(
    sessions: State<'_, Sessions>,
    id: String,
    run_id: String,
    table: String,
    filter: String,
) -> Result<f64, CommandError> {
    Ok(sessions.count_rows(&id, &run_id, &table, &filter).await?)
}

/// The SQL `save_table` runs for the changes, for the user to read.
#[tauri::command]
pub async fn table_changes_sql(
    sessions: State<'_, Sessions>,
    id: String,
    table: String,
    changes: Vec<RowChange>,
) -> Result<String, CommandError> {
    Ok(sessions.changes_sql(&id, &table, &changes).await?)
}

#[tauri::command]
pub async fn save_table(
    sessions: State<'_, Sessions>,
    id: String,
    table: String,
    changes: Vec<RowChange>,
) -> Result<(), CommandError> {
    Ok(sessions.apply_changes(&id, &table, &changes).await?)
}

/// The statements to ask about before `run_query`: an `UPDATE` or `DELETE` without a `WHERE`.
#[tauri::command]
pub async fn unfiltered_writes(
    sessions: State<'_, Sessions>,
    id: String,
    sql: String,
) -> Result<Vec<String>, CommandError> {
    Ok(sessions.unfiltered_writes(&id, &sql).await?)
}

#[tauri::command]
pub async fn run_query(
    sessions: State<'_, Sessions>,
    id: String,
    run_id: String,
    sql: String,
) -> Result<QueryResult, CommandError> {
    Ok(sessions.run_query(&id, &run_id, &sql).await?)
}

#[tauri::command]
pub async fn stop_query(
    sessions: State<'_, Sessions>,
    id: String,
    run_id: String,
) -> Result<(), CommandError> {
    Ok(sessions.stop_query(&id, &run_id).await?)
}

#[tauri::command]
pub async fn connections_to_reconnect(
    store: State<'_, Store>,
) -> Result<Vec<String>, CommandError> {
    Ok(store.connections_to_reconnect().await?)
}

#[cfg(test)]
mod tests {
    use std::collections::{BTreeMap, BTreeSet};
    use std::sync::Arc;

    use dbrew_core::{Endpoint, ServerEndpoint, SshAuth, SshTunnel};
    use dbrew_store::MemorySecrets;
    use tauri::async_runtime::block_on;

    use super::*;

    const SHOWN: &str = "SHA256:shown";

    fn config(ssh: bool) -> ConnectionConfig {
        ConnectionConfig {
            endpoint: Endpoint::Server(ServerEndpoint {
                host: "db".to_owned(),
                port: 5432,
                ssh: ssh.then(|| SshTunnel {
                    host: "bastion".to_owned(),
                    port: 22,
                    username: "deploy".to_owned(),
                    auth: SshAuth::Agent,
                }),
            }),
            auth_method: None,
            values: BTreeMap::new(),
            saved_secrets: BTreeSet::new(),
        }
    }

    /// A server that shows the `SHOWN` key: connecting works only when that key is the known one.
    async fn server(known_host: Option<&str>) -> Result<(), DriverError> {
        if known_host == Some(SHOWN) {
            Ok(())
        } else {
            Err(DriverError::UnknownHostKey {
                fingerprint: SHOWN.to_owned(),
            })
        }
    }

    async fn store() -> Store {
        Store::in_memory(Arc::new(MemorySecrets::default()))
            .await
            .unwrap()
    }

    #[test]
    fn asks_about_the_key_of_a_server_nobody_trusted_yet() {
        block_on(async {
            let store = store().await;

            let asked = with_host_key(&store, &config(true), None, server)
                .await
                .unwrap()
                .unwrap_err();

            assert_eq!(
                (
                    asked.host.as_str(),
                    asked.fingerprint.as_str(),
                    asked.changed
                ),
                ("bastion", SHOWN, false)
            );
        });
    }

    #[test]
    fn remembers_an_accepted_key_once_the_connection_worked() {
        block_on(async {
            let store = store().await;

            with_host_key(&store, &config(true), Some(SHOWN.to_owned()), server)
                .await
                .unwrap()
                .unwrap();

            let stored = store.ssh_host_key("bastion", 22).await.unwrap();
            assert_eq!(stored.as_deref(), Some(SHOWN));
        });
    }

    #[test]
    fn does_not_remember_an_accepted_key_the_server_did_not_show() {
        block_on(async {
            let store = store().await;
            let accepted = Some("SHA256:other".to_owned());

            let asked = with_host_key(&store, &config(true), accepted, server)
                .await
                .unwrap();

            let stored = store.ssh_host_key("bastion", 22).await.unwrap();
            assert_eq!((asked.is_err(), stored), (true, None));
        });
    }

    #[test]
    fn connects_without_asking_to_a_server_with_the_stored_key() {
        block_on(async {
            let store = store().await;
            store.trust_ssh_host("bastion", 22, SHOWN).await.unwrap();

            let connected = with_host_key(&store, &config(true), None, server)
                .await
                .unwrap();

            assert!(connected.is_ok());
        });
    }

    #[test]
    fn says_that_the_key_changed_when_another_one_was_trusted() {
        block_on(async {
            let store = store().await;
            store
                .trust_ssh_host("bastion", 22, "SHA256:old")
                .await
                .unwrap();

            let asked = with_host_key(&store, &config(true), None, server)
                .await
                .unwrap()
                .unwrap_err();

            assert!(asked.changed);
        });
    }

    #[test]
    fn checks_no_host_key_without_an_ssh_tunnel() {
        block_on(async {
            let store = store().await;

            let connected = with_host_key(&store, &config(false), None, async |known_host| {
                Ok::<_, DriverError>(known_host.map(str::to_owned))
            })
            .await
            .unwrap();

            assert_eq!(connected.ok(), Some(None));
        });
    }
}
