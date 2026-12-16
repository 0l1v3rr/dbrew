use dbrew_core::{Project, project_name};

use crate::connections::StoredConfig;
use crate::{Store, StoreError};

#[derive(sqlx::FromRow)]
struct ProjectRow {
    id: String,
    name: String,
    url: Option<String>,
    icon: Option<String>,
}

impl From<ProjectRow> for Project {
    fn from(row: ProjectRow) -> Self {
        Project {
            id: row.id,
            name: row.name,
            url: row.url,
            icon: row.icon,
        }
    }
}

impl Store {
    pub async fn list_projects(&self) -> Result<Vec<Project>, StoreError> {
        let rows: Vec<ProjectRow> =
            sqlx::query_as("SELECT id, name, url, icon FROM projects ORDER BY position, rowid")
                .fetch_all(&self.pool)
                .await?;
        Ok(rows.into_iter().map(Project::from).collect())
    }

    pub async fn create_project(&self, name: &str) -> Result<Project, StoreError> {
        let name = project_name(name)?;
        let id: String = sqlx::query_scalar(concat!(
            "INSERT INTO projects (id, name, position) \
             VALUES (lower(hex(randomblob(16))), ?, ",
            next_position!("projects"),
            ") RETURNING id"
        ))
        .bind(name)
        .fetch_one(&self.pool)
        .await?;
        Ok(Project {
            id,
            name: name.to_owned(),
            url: None,
            icon: None,
        })
    }

    pub async fn update_project(&self, project: &Project) -> Result<(), StoreError> {
        let updated = sqlx::query("UPDATE projects SET name = ?, url = ?, icon = ? WHERE id = ?")
            .bind(project_name(&project.name)?)
            .bind(&project.url)
            .bind(&project.icon)
            .bind(&project.id)
            .execute(&self.pool)
            .await?;
        if updated.rows_affected() == 0 {
            return Err(StoreError::ProjectNotFound(project.id.clone()));
        }
        Ok(())
    }

    pub async fn reorder_projects(&self, ids: &[String]) -> Result<(), StoreError> {
        let mut tx = self.pool.begin().await?;
        for (position, id) in (0_i64..).zip(ids) {
            sqlx::query("UPDATE projects SET position = ? WHERE id = ?")
                .bind(position)
                .bind(id)
                .execute(&mut *tx)
                .await?;
        }
        tx.commit().await?;
        Ok(())
    }

    /// Deletes the project. Its connections are deleted too, or move out of the project.
    pub async fn delete_project(&self, id: &str, with_connections: bool) -> Result<(), StoreError> {
        let mut tx = self.pool.begin().await?;
        let mut secret_keys = Vec::new();
        if with_connections {
            let deleted: Vec<StoredConfig> =
                sqlx::query_as("DELETE FROM connections WHERE project_id = ? RETURNING id, config")
                    .bind(id)
                    .fetch_all(&mut *tx)
                    .await?;
            for row in &deleted {
                secret_keys.extend(row.secret_keys()?);
            }
        } else {
            sqlx::query(concat!(
                "UPDATE connections SET project_id = NULL, position = position + ",
                next_position!("connections WHERE project_id IS NULL"),
                " WHERE project_id = ?"
            ))
            .bind(id)
            .execute(&mut *tx)
            .await?;
        }
        let deleted = sqlx::query("DELETE FROM projects WHERE id = ?")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        if deleted.rows_affected() == 0 {
            return Err(StoreError::ProjectNotFound(id.to_owned()));
        }
        tx.commit().await?;
        self.delete_secrets(secret_keys).await
    }
}

#[cfg(test)]
mod tests {
    use crate::StoreError;
    use crate::secrets::connection_secret_key;
    use crate::tests::{new_connection, test_store};

    #[tokio::test]
    async fn lists_projects_in_creation_order() {
        let (store, _) = test_store().await;
        store.create_project("Shop").await.unwrap();
        store.create_project("Blog").await.unwrap();

        let names: Vec<_> = store
            .list_projects()
            .await
            .unwrap()
            .into_iter()
            .map(|project| project.name)
            .collect();

        assert_eq!(names, ["Shop", "Blog"]);
    }

    #[tokio::test]
    async fn trims_the_project_name() {
        let (store, _) = test_store().await;

        let project = store.create_project("  Shop ").await.unwrap();

        assert_eq!(project.name, "Shop");
    }

    #[tokio::test]
    async fn refuses_a_blank_project_name() {
        let (store, _) = test_store().await;
        let mut project = store.create_project("Shop").await.unwrap();
        project.name = "  ".to_owned();

        let error = store.update_project(&project).await.unwrap_err();

        assert!(matches!(error, StoreError::InvalidProject(_)));
    }

    #[tokio::test]
    async fn reports_an_unknown_project_on_update() {
        let (store, _) = test_store().await;
        let mut project = store.create_project("Shop").await.unwrap();
        project.id = "missing".to_owned();

        let error = store.update_project(&project).await.unwrap_err();

        assert!(matches!(error, StoreError::ProjectNotFound(id) if id == "missing"));
    }

    #[tokio::test]
    async fn reports_an_unknown_project_on_delete() {
        let (store, _) = test_store().await;

        let error = store.delete_project("missing", true).await.unwrap_err();

        assert!(matches!(error, StoreError::ProjectNotFound(id) if id == "missing"));
    }

    #[tokio::test]
    async fn saves_project_changes() {
        let (store, _) = test_store().await;
        let mut project = store.create_project("Shop").await.unwrap();
        project.name = "Shop 2".to_owned();
        project.url = Some("https://shop.example.com".to_owned());

        store.update_project(&project).await.unwrap();

        assert_eq!(store.list_projects().await.unwrap(), [project]);
    }

    #[tokio::test]
    async fn keeps_the_new_project_order() {
        let (store, _) = test_store().await;
        let shop = store.create_project("Shop").await.unwrap();
        let blog = store.create_project("Blog").await.unwrap();

        store
            .reorder_projects(&[blog.id.clone(), shop.id.clone()])
            .await
            .unwrap();

        assert_eq!(store.list_projects().await.unwrap(), [blog, shop]);
    }

    #[tokio::test]
    async fn moves_the_connections_of_a_deleted_project_out_of_it() {
        let (store, _) = test_store().await;
        let shop = store.create_project("Shop").await.unwrap();
        let connection = store
            .create_connection(&new_connection(Some(&shop.id)), &Default::default())
            .await
            .unwrap();

        store.delete_project(&shop.id, false).await.unwrap();

        let connections = store.list_connections().await.unwrap();
        assert_eq!(connections.len(), 1);
        assert_eq!(connections[0].id, connection.id);
        assert_eq!(connections[0].project_id, None);
    }

    #[tokio::test]
    async fn deletes_the_connections_with_the_project_when_asked_to() {
        let (store, _) = test_store().await;
        let shop = store.create_project("Shop").await.unwrap();
        store
            .create_connection(&new_connection(Some(&shop.id)), &Default::default())
            .await
            .unwrap();

        store.delete_project(&shop.id, true).await.unwrap();

        assert!(store.list_connections().await.unwrap().is_empty());
        assert!(store.list_projects().await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn deletes_the_saved_passwords_of_the_deleted_connections() {
        let (store, secrets_store) = test_store().await;
        let shop = store.create_project("Shop").await.unwrap();
        let secrets =
            dbrew_core::ConnectionSecrets([("password".to_owned(), "db-secret".to_owned())].into());
        let connection = store
            .create_connection(&new_connection(Some(&shop.id)), &secrets)
            .await
            .unwrap();

        store.delete_project(&shop.id, true).await.unwrap();

        let key = connection_secret_key(&connection.id, "password");
        assert_eq!(secrets_store.get(&key), None);
    }
}
