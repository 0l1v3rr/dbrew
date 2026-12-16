use dbrew_core::Project;

use crate::{Store, StoreError};

impl Store {
    pub async fn list_projects(&self) -> Result<Vec<Project>, StoreError> {
        let rows: Vec<(String, String, Option<String>, Option<String>)> =
            sqlx::query_as("SELECT id, name, url, icon FROM projects ORDER BY position, rowid")
                .fetch_all(&self.pool)
                .await?;
        Ok(rows
            .into_iter()
            .map(|(id, name, url, icon)| Project {
                id,
                name,
                url,
                icon,
            })
            .collect())
    }

    pub async fn create_project(&self, name: &str) -> Result<Project, StoreError> {
        let id: String = sqlx::query_scalar(
            "INSERT INTO projects (id, name, position) \
             VALUES (lower(hex(randomblob(16))), ?, \
                     (SELECT COALESCE(MAX(position), -1) + 1 FROM projects)) \
             RETURNING id",
        )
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
        sqlx::query("UPDATE projects SET name = ?, url = ?, icon = ? WHERE id = ?")
            .bind(&project.name)
            .bind(&project.url)
            .bind(&project.icon)
            .bind(&project.id)
            .execute(&self.pool)
            .await?;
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
        let connection_ids: Vec<String> =
            sqlx::query_scalar("SELECT id FROM connections WHERE project_id = ?")
                .bind(id)
                .fetch_all(&self.pool)
                .await?;
        if with_connections {
            for connection_id in &connection_ids {
                self.delete_connection_secrets(connection_id)?;
            }
        }

        let mut tx = self.pool.begin().await?;
        if with_connections {
            sqlx::query("DELETE FROM connections WHERE project_id = ?")
                .bind(id)
                .execute(&mut *tx)
                .await?;
        } else {
            sqlx::query(
                "UPDATE connections \
                 SET project_id = NULL, \
                     position = position + \
                         (SELECT COALESCE(MAX(position), -1) + 1 FROM connections \
                          WHERE project_id IS NULL) \
                 WHERE project_id = ?",
            )
            .bind(id)
            .execute(&mut *tx)
            .await?;
        }
        sqlx::query("DELETE FROM projects WHERE id = ?")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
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
            .create_connection(&new_connection(Some(&shop.id)), Default::default())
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
            .create_connection(&new_connection(Some(&shop.id)), Default::default())
            .await
            .unwrap();

        store.delete_project(&shop.id, true).await.unwrap();

        assert!(store.list_connections().await.unwrap().is_empty());
        assert!(store.list_projects().await.unwrap().is_empty());
    }
}
