use std::collections::HashMap;
use std::sync::Arc;

use dbrew_core::{
    AccessGrid, Connection, ConnectionSecrets, DatabaseOptions, ForeignKey, KeyChange, KeyPage,
    KeyQuery, KeyValue, QueryResult, RowChange, SchemaNode, SchemaObjects, SchemaStructure,
    StructureChange, TableDetails, TablePage, TableQuery, TableStructure, UserList,
};
use tokio::sync::RwLock;

use crate::{Driver, DriverError, connect};

/// The connections that are open right now, by connection id. A clone shares them.
#[derive(Clone, Default)]
pub struct Sessions {
    open: Arc<RwLock<HashMap<String, Arc<dyn Driver>>>>,
}

impl Sessions {
    /// Opens the connection. One that was already open is replaced and closed.
    pub async fn open(
        &self,
        connection: &Connection,
        secrets: &ConnectionSecrets,
        known_host: Option<&str>,
    ) -> Result<(), DriverError> {
        let driver = connect(connection.engine, &connection.config, secrets, known_host).await?;
        let replaced = self
            .open
            .write()
            .await
            .insert(connection.id.clone(), driver);
        if let Some(replaced) = replaced {
            replaced.close().await;
        }
        Ok(())
    }

    pub async fn close(&self, id: &str) {
        let closed = self.open.write().await.remove(id);
        if let Some(closed) = closed {
            closed.close().await;
        }
    }

    pub async fn schema(&self, id: &str) -> Result<Vec<SchemaNode>, DriverError> {
        self.driver(id).await?.schema().await
    }

    pub async fn foreign_keys(&self, id: &str) -> Result<Vec<ForeignKey>, DriverError> {
        self.driver(id).await?.sql()?.foreign_keys().await
    }

    pub async fn table_details(&self, id: &str) -> Result<Vec<TableDetails>, DriverError> {
        self.driver(id).await?.sql()?.table_details().await
    }

    pub async fn schema_structure(
        &self,
        id: &str,
        schema: &str,
    ) -> Result<SchemaStructure, DriverError> {
        self.driver(id).await?.sql()?.schema_structure(schema).await
    }

    pub async fn schema_objects(
        &self,
        id: &str,
        schema: &str,
    ) -> Result<SchemaObjects, DriverError> {
        self.driver(id).await?.sql()?.schema_objects(schema).await
    }

    pub async fn table_structure(
        &self,
        id: &str,
        table: &str,
    ) -> Result<TableStructure, DriverError> {
        self.driver(id).await?.sql()?.table_structure(table).await
    }

    pub async fn database_options(&self, id: &str) -> Result<DatabaseOptions, DriverError> {
        self.driver(id).await?.sql()?.database_options().await
    }

    pub async fn users(&self, id: &str) -> Result<UserList, DriverError> {
        self.driver(id).await?.sql()?.users().await
    }

    pub async fn table_access(&self, id: &str, table: &str) -> Result<AccessGrid, DriverError> {
        self.driver(id).await?.sql()?.table_access(table).await
    }

    pub async fn user_access(
        &self,
        id: &str,
        user: &str,
        schema: &str,
    ) -> Result<AccessGrid, DriverError> {
        self.driver(id)
            .await?
            .sql()?
            .user_access(user, schema)
            .await
    }

    /// The SQL of a change for the user to read, so without the password in it.
    pub async fn structure_sql(
        &self,
        id: &str,
        change: &StructureChange,
    ) -> Result<String, DriverError> {
        self.driver(id)
            .await?
            .sql()?
            .structure_sql(&change.masked())
            .await
    }

    /// Runs a change with a password in it. `shown` is the SQL the user read: when the change
    /// would be another one by now, nothing runs.
    pub async fn run_change(
        &self,
        id: &str,
        run_id: &str,
        change: &StructureChange,
        shown: &str,
    ) -> Result<QueryResult, DriverError> {
        let driver = self.driver(id).await?;
        let structure = driver.sql()?;
        if structure.structure_sql(&change.masked()).await? != shown {
            return Err(DriverError::InvalidChange(
                "the database changed in the meantime: check the SQL again",
            ));
        }
        let sql = structure.structure_sql(change).await?;
        driver.run_query(run_id, &sql).await
    }

    pub async fn table_page(
        &self,
        id: &str,
        table: &str,
        query: &TableQuery,
    ) -> Result<TablePage, DriverError> {
        self.driver(id).await?.sql()?.table_page(table, query).await
    }

    pub async fn count_rows(
        &self,
        id: &str,
        run_id: &str,
        table: &str,
        filter: &str,
    ) -> Result<f64, DriverError> {
        self.driver(id)
            .await?
            .sql()?
            .count_rows(run_id, table, filter)
            .await
    }

    /// The SQL of row changes, for the user to read.
    pub async fn changes_sql(
        &self,
        id: &str,
        table: &str,
        changes: &[RowChange],
    ) -> Result<String, DriverError> {
        self.driver(id)
            .await?
            .sql()?
            .changes_sql(table, changes)
            .await
    }

    pub async fn apply_changes(
        &self,
        id: &str,
        table: &str,
        changes: &[RowChange],
    ) -> Result<(), DriverError> {
        self.driver(id)
            .await?
            .sql()?
            .apply_changes(table, changes)
            .await
    }

    /// The statements in `text` that change every row of a table because a `WHERE` is missing.
    pub async fn unfiltered_writes(
        &self,
        id: &str,
        text: &str,
    ) -> Result<Vec<String>, DriverError> {
        Ok(self.driver(id).await?.unfiltered_writes(text))
    }

    pub async fn run_query(
        &self,
        id: &str,
        run_id: &str,
        sql: &str,
    ) -> Result<QueryResult, DriverError> {
        self.driver(id).await?.run_query(run_id, sql).await
    }

    pub async fn stop_query(&self, id: &str, run_id: &str) -> Result<(), DriverError> {
        self.driver(id).await?.stop_query(run_id).await
    }

    pub async fn key_page(&self, id: &str, query: &KeyQuery) -> Result<KeyPage, DriverError> {
        self.driver(id).await?.keys()?.key_page(query).await
    }

    pub async fn key_value(
        &self,
        id: &str,
        key: &str,
        cursor: Option<&str>,
    ) -> Result<KeyValue, DriverError> {
        self.driver(id).await?.keys()?.key_value(key, cursor).await
    }

    pub async fn key_change_commands(
        &self,
        id: &str,
        change: &KeyChange,
    ) -> Result<String, DriverError> {
        self.driver(id)
            .await?
            .keys()?
            .key_change_commands(change)
            .await
    }

    pub async fn change_key(
        &self,
        id: &str,
        change: &KeyChange,
        shown: &str,
    ) -> Result<(), DriverError> {
        self.driver(id)
            .await?
            .keys()?
            .change_key(change, shown)
            .await
    }

    /// The driver of an open connection, for a caller that works with it directly.
    pub async fn driver(&self, id: &str) -> Result<Arc<dyn Driver>, DriverError> {
        self.open
            .read()
            .await
            .get(id)
            .cloned()
            .ok_or_else(|| DriverError::NotConnected(id.to_owned()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn reports_a_connection_that_is_not_open() {
        let sessions = Sessions::default();

        let error = sessions.schema("c1").await.unwrap_err();

        assert_eq!(error, DriverError::NotConnected("c1".to_owned()));
    }

    #[tokio::test]
    async fn closing_a_connection_that_is_not_open_does_nothing() {
        let sessions = Sessions::default();

        sessions.close("c1").await;

        assert!(sessions.open.read().await.is_empty());
    }
}
