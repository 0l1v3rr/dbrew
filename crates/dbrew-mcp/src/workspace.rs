//! The tools that set up DBrew itself: its projects and its connections (D-048).

use std::path::PathBuf;
use std::time::Instant;

use dbrew_core::{
    Connection, ConnectionInput, McpFieldChange, Project, fetch_favicon, project_name,
    read_icon_file,
};
use dbrew_store::StoreError;
use rmcp::schemars::{self, JsonSchema};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::connection_draft::{
    ConnectionFields, NONE, as_input, changes, edited_connection, find_engine, new_connection,
};
use crate::tools::{Done, DraftAnswer, DraftRequest, Mcp, McpError, connection_json, count};

const ICON_OF_WEBSITE: &str = "website";

#[derive(Debug, Default, Deserialize, JsonSchema)]
pub struct ProjectFields {
    /// The address of the app that uses these databases, or "none" for no website.
    pub website: Option<String>,
    /// The full path of an image file on this computer (PNG, SVG, ICO, JPEG, WebP or GIF, up to
    /// 512 KB), "website" to fetch the icon of the project's website, or "none" for no icon.
    pub icon: Option<String>,
}

impl ProjectFields {
    async fn apply(self, project: &mut Project) -> Result<(), McpError> {
        if let Some(website) = self.website {
            let website = website.trim();
            project.url = (!website.is_empty() && website != NONE).then(|| website.to_owned());
        }
        if let Some(icon) = self.icon {
            project.icon = load_icon(icon, project.url.as_deref()).await?;
        }
        Ok(())
    }
}

async fn load_icon(icon: String, website: Option<&str>) -> Result<Option<String>, McpError> {
    if icon == NONE {
        return Ok(None);
    }
    if icon == ICON_OF_WEBSITE {
        let website = website.ok_or(McpError::NoWebsite)?;
        return Ok(Some(fetch_favicon(website).await?));
    }
    let image = tokio::task::spawn_blocking(move || read_icon_file(&PathBuf::from(icon)))
        .await
        .map_err(|_| McpError::Interrupted)??;
    Ok(Some(image))
}

fn project_json(project: &Project) -> Value {
    json!({
        "id": project.id,
        "name": project.name,
        "website": project.url,
        "hasIcon": project.icon.is_some(),
    })
}

/// The name, when no other project has it: letter case does not make it another one.
fn free_name<'a>(name: &'a str, id: &str, projects: &[Project]) -> Result<&'a str, McpError> {
    let name = project_name(name).map_err(StoreError::from)?;
    let taken = projects.iter().find(|project| {
        project.id != id && project.name.trim().to_lowercase() == name.to_lowercase()
    });
    match taken {
        Some(project) => Err(McpError::ProjectExists {
            name: project.name.clone(),
            id: project.id.clone(),
        }),
        None => Ok(name),
    }
}

struct Draft {
    connection: ConnectionInput,
    changes: Vec<McpFieldChange>,
}

impl Mcp {
    pub async fn list_projects(&self, client: Option<&str>) -> Result<String, McpError> {
        let started = Instant::now();
        let result = self.projects().await;
        self.record(client, "list_projects", None, None, started, result)
            .await
    }

    pub async fn create_project(
        &self,
        client: Option<&str>,
        name: &str,
        fields: ProjectFields,
    ) -> Result<String, McpError> {
        let mcp = self.clone();
        let named = name.to_owned();
        self.in_own_task(client, "create_project", name, async move {
            mcp.add_project(&named, fields).await
        })
        .await
    }

    pub async fn update_project(
        &self,
        client: Option<&str>,
        id: &str,
        name: Option<String>,
        fields: ProjectFields,
    ) -> Result<String, McpError> {
        let mcp = self.clone();
        let changed = id.to_owned();
        self.in_own_task(client, "update_project", id, async move {
            mcp.change_project(&changed, name, fields).await
        })
        .await
    }

    /// Opens the form of a new connection in the app. The user saves it.
    pub async fn create_connection(
        &self,
        client: Option<&str>,
        engine: &str,
        fields: ConnectionFields,
    ) -> Result<String, McpError> {
        let started = Instant::now();
        let draft = self.new_draft(engine, fields).await;
        self.save_draft(client, "create_connection", None, draft, started)
            .await
    }

    /// Opens the form of a saved connection in the app with the changes. The user saves it.
    pub async fn update_connection(
        &self,
        client: Option<&str>,
        id: &str,
        fields: ConnectionFields,
        remove_ssh: bool,
    ) -> Result<String, McpError> {
        let started = Instant::now();
        let (saved, draft) = match self.connection(id).await {
            Ok(saved) => {
                let draft = self.edit_draft(&saved, fields, remove_ssh).await;
                (Some(saved), draft)
            }
            Err(error) => (None, Err(error)),
        };
        self.save_draft(client, "update_connection", saved, draft, started)
            .await
    }

    async fn projects(&self) -> Result<Done, McpError> {
        let projects = self.store().list_projects().await?;
        Ok(Done {
            summary: count(projects.len(), "project", "projects"),
            text: projects
                .iter()
                .map(project_json)
                .collect::<Value>()
                .to_string(),
            image: None,
        })
    }

    async fn add_project(&self, name: &str, fields: ProjectFields) -> Result<Done, McpError> {
        let projects = self.store().list_projects().await?;
        let mut project = Project {
            id: String::new(),
            name: free_name(name, "", &projects)?.to_owned(),
            url: None,
            icon: None,
        };
        // The icon comes first: when it cannot be loaded, no half-made project stays behind.
        fields.apply(&mut project).await?;
        project.id = self.store().create_project(&project.name).await?.id;
        self.store().update_project(&project).await?;
        self.ui().workspace_changed();
        Ok(Done {
            summary: "created".to_owned(),
            text: project_json(&project).to_string(),
            image: None,
        })
    }

    async fn change_project(
        &self,
        id: &str,
        name: Option<String>,
        fields: ProjectFields,
    ) -> Result<Done, McpError> {
        let projects = self.store().list_projects().await?;
        let mut project = projects
            .iter()
            .find(|project| project.id == id)
            .cloned()
            .ok_or_else(|| McpError::UnknownProject(id.to_owned()))?;
        if let Some(name) = name {
            free_name(&name, id, &projects)?.clone_into(&mut project.name);
        }
        fields.apply(&mut project).await?;
        self.store().update_project(&project).await?;
        self.ui().workspace_changed();
        Ok(Done {
            summary: format!("changed {}", project.name),
            text: project_json(&project).to_string(),
            image: None,
        })
    }

    async fn new_draft(&self, engine: &str, fields: ConnectionFields) -> Result<Draft, McpError> {
        let engine =
            find_engine(engine).ok_or_else(|| McpError::UnknownEngine(engine.to_owned()))?;
        let connection = new_connection(engine, fields)?;
        self.projects_for(&connection).await?;
        Ok(Draft {
            connection,
            changes: Vec::new(),
        })
    }

    async fn edit_draft(
        &self,
        saved: &Connection,
        fields: ConnectionFields,
        remove_ssh: bool,
    ) -> Result<Draft, McpError> {
        let connection = edited_connection(saved, fields, remove_ssh)?;
        let projects = self.projects_for(&connection).await?;
        let changes = changes(&as_input(saved), &connection, &projects);
        if changes.is_empty() {
            return Err(McpError::NothingToChange);
        }
        Ok(Draft {
            connection,
            changes,
        })
    }

    /// The projects, once it is clear that the connection goes into one of them or into none.
    async fn projects_for(&self, connection: &ConnectionInput) -> Result<Vec<Project>, McpError> {
        let projects = self.store().list_projects().await?;
        match &connection.project_id {
            Some(id) if !projects.iter().any(|project| project.id == *id) => {
                Err(McpError::UnknownProject(id.clone()))
            }
            _ => Ok(projects),
        }
    }

    /// Waits in a task of its own, so the form stays open and the outcome is logged also when
    /// the client gives up first: some stop a call after a minute.
    async fn save_draft(
        &self,
        client: Option<&str>,
        tool: &'static str,
        saved: Option<Connection>,
        draft: Result<Draft, McpError>,
        started: Instant,
    ) -> Result<String, McpError> {
        let mcp = self.clone();
        let client = client.map(str::to_owned);
        tokio::spawn(async move {
            let id = saved.as_ref().map(|connection| connection.id.clone());
            let result = match draft {
                Ok(draft) => mcp.wait_for_user(client.clone(), id, draft).await,
                Err(error) => Err(error),
            };
            let (connection, result) = match result {
                Ok((connection, done)) => (Some(connection), Ok(done)),
                Err(error) => (saved, Err(error)),
            };
            mcp.record(
                client.as_deref(),
                tool,
                connection.as_ref(),
                None,
                started,
                result,
            )
            .await
        })
        .await
        .map_err(|_| McpError::Interrupted)?
    }

    async fn wait_for_user(
        &self,
        client: Option<String>,
        connection_id: Option<String>,
        draft: Draft,
    ) -> Result<(Connection, Done), McpError> {
        let request = DraftRequest {
            client,
            connection_id,
            connection: draft.connection,
            changes: draft.changes,
        };
        let id = match self.ui().save_connection(request).await {
            DraftAnswer::Saved(id) => id,
            DraftAnswer::Closed => return Err(McpError::NotSaved),
            DraftAnswer::NoAnswer => return Err(McpError::NotSavedYet),
        };
        let connection = self.connection(&id).await?;
        let projects = self.store().list_projects().await?;
        let done = Done {
            summary: "saved by the user".to_owned(),
            text: connection_json(&connection, &projects).to_string(),
            image: None,
        };
        Ok((connection, done))
    }

    /// Runs the work and its log entry in a task of their own: a client that goes away leaves no
    /// half-made project and nothing unlogged.
    async fn in_own_task(
        &self,
        client: Option<&str>,
        tool: &'static str,
        statement: &str,
        work: impl Future<Output = Result<Done, McpError>> + Send + 'static,
    ) -> Result<String, McpError> {
        let started = Instant::now();
        let mcp = self.clone();
        let client = client.map(str::to_owned);
        let statement = Some(statement.to_owned());
        tokio::spawn(async move {
            let result = work.await;
            mcp.record(client.as_deref(), tool, None, statement, started, result)
                .await
        })
        .await
        .map_err(|_| McpError::Interrupted)?
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicU32, Ordering};

    use async_trait::async_trait;
    use dbrew_core::{AiAccess, ConnectionSecrets, McpDrawing, McpLogEntry};
    use dbrew_drivers::Sessions;
    use dbrew_store::{MemorySecrets, Store};
    use tokio::sync::Mutex;

    use super::*;
    use crate::tools::{AppUi, ApprovalRequest, DiagramRequest};

    /// A user who saves every form as it is, with a password, or closes it.
    struct User {
        store: Store,
        saves: bool,
        asked: Mutex<Vec<DraftRequest>>,
        workspace_changed: AtomicU32,
    }

    #[async_trait]
    impl AppUi for User {
        async fn approve(&self, _request: ApprovalRequest) -> bool {
            false
        }

        async fn save_connection(&self, request: DraftRequest) -> DraftAnswer {
            self.asked.lock().await.push(request.clone());
            if !self.saves {
                return DraftAnswer::Closed;
            }
            let secrets = ConnectionSecrets([("password".to_owned(), "hunter2".to_owned())].into());
            let saved = match &request.connection_id {
                Some(id) => {
                    self.store
                        .update_connection(id, &request.connection, &secrets)
                        .await
                }
                None => {
                    self.store
                        .create_connection(&request.connection, &secrets)
                        .await
                }
            };
            DraftAnswer::Saved(saved.unwrap().id)
        }

        async fn draw_diagram(&self, _request: DiagramRequest) -> Result<McpDrawing, McpError> {
            Err(McpError::NotDrawn)
        }

        fn workspace_changed(&self) {
            self.workspace_changed.fetch_add(1, Ordering::Relaxed);
        }
    }

    struct Setup {
        mcp: Mcp,
        store: Store,
        user: Arc<User>,
    }

    async fn setup(saves: bool) -> Setup {
        let store = Store::in_memory(Arc::new(MemorySecrets::default()))
            .await
            .unwrap();
        let user = Arc::new(User {
            store: store.clone(),
            saves,
            asked: Mutex::default(),
            workspace_changed: AtomicU32::new(0),
        });
        let mcp = Mcp::new(
            store.clone(),
            Sessions::default(),
            user.clone(),
            PathBuf::new(),
        );
        Setup { mcp, store, user }
    }

    fn shop() -> ConnectionFields {
        ConnectionFields {
            name: Some("Shop".to_owned()),
            host: Some("db.internal".to_owned()),
            ..ConnectionFields::default()
        }
    }

    fn in_project(id: &str) -> ConnectionFields {
        ConnectionFields {
            project: Some(id.to_owned()),
            ..ConnectionFields::default()
        }
    }

    fn json(text: &str) -> Value {
        serde_json::from_str(text).unwrap()
    }

    async fn last_call(setup: &Setup) -> McpLogEntry {
        setup.store.mcp_log(1).await.unwrap().remove(0)
    }

    #[tokio::test]
    async fn a_created_project_shows_up_in_the_list_with_its_icon() {
        let setup = setup(true).await;
        let folder = tempfile::tempdir().unwrap();
        let logo = folder.path().join("logo.png");
        std::fs::write(&logo, b"png").unwrap();
        let fields = ProjectFields {
            website: Some("https://shop.example.com".to_owned()),
            icon: Some(logo.to_str().unwrap().to_owned()),
        };

        let created = setup
            .mcp
            .create_project(None, " Webshop ", fields)
            .await
            .unwrap();

        let stored = setup.store.list_projects().await.unwrap().remove(0);
        let expected = json!({
            "id": stored.id,
            "name": "Webshop",
            "website": "https://shop.example.com",
            "hasIcon": true,
        });
        assert_eq!(stored.icon.as_deref(), Some("data:image/png;base64,cG5n"));
        assert_eq!(json(&created), expected);
        assert_eq!(
            json(&setup.mcp.list_projects(None).await.unwrap()),
            json!([expected])
        );
    }

    #[tokio::test]
    async fn refuses_a_second_project_with_the_same_name_and_gives_the_id_of_the_first() {
        let setup = setup(true).await;
        let first = setup.store.create_project("Webshop").await.unwrap();

        let error = setup
            .mcp
            .create_project(None, "webshop ", ProjectFields::default())
            .await
            .unwrap_err();

        assert!(matches!(error, McpError::ProjectExists { id, .. } if id == first.id));
        assert_eq!(setup.store.list_projects().await.unwrap().len(), 1);
    }

    #[tokio::test]
    async fn an_icon_that_cannot_be_loaded_leaves_no_project_behind() {
        let icons = ["/nowhere/logo.png", "website"];
        for icon in icons {
            let setup = setup(true).await;
            let fields = ProjectFields {
                website: None,
                icon: Some(icon.to_owned()),
            };

            let result = setup.mcp.create_project(None, "Webshop", fields).await;

            assert!(result.is_err(), "{icon}");
            assert!(setup.store.list_projects().await.unwrap().is_empty());
        }
    }

    #[tokio::test]
    async fn an_updated_project_keeps_what_was_not_named() {
        let setup = setup(true).await;
        let mut project = setup.store.create_project("Webshop").await.unwrap();
        project.url = Some("https://shop.example.com".to_owned());
        project.icon = Some("data:image/png;base64,cG5n".to_owned());
        setup.store.update_project(&project).await.unwrap();
        let fields = ProjectFields {
            website: None,
            icon: Some(NONE.to_owned()),
        };

        setup
            .mcp
            .update_project(None, &project.id, Some("webshop".to_owned()), fields)
            .await
            .unwrap();

        project.name = "webshop".to_owned();
        project.icon = None;
        assert_eq!(setup.store.list_projects().await.unwrap(), [project]);
    }

    #[tokio::test]
    async fn tells_the_app_about_a_project_it_created_or_changed() {
        let setup = setup(true).await;

        let created = setup
            .mcp
            .create_project(None, "Webshop", ProjectFields::default())
            .await
            .unwrap();
        let created = json(&created);
        let id = created["id"].as_str().unwrap();
        setup
            .mcp
            .update_project(None, id, Some("Shop".to_owned()), ProjectFields::default())
            .await
            .unwrap();

        assert_eq!(setup.user.workspace_changed.load(Ordering::Relaxed), 2);
    }

    #[tokio::test]
    async fn gives_back_the_connection_the_user_saved() {
        let setup = setup(true).await;
        let project = setup.store.create_project("Webshop").await.unwrap();
        let fields = ConnectionFields {
            project: Some(project.id),
            ..shop()
        };

        let created = setup
            .mcp
            .create_connection(None, "postgres", fields)
            .await
            .unwrap();

        let stored = setup.store.list_connections().await.unwrap().remove(0);
        assert!(!created.contains("hunter2"), "{created}");
        assert_eq!(
            json(&created),
            json!({
                "id": stored.id,
                "name": "Shop",
                "project": "Webshop",
                "engine": "PostgreSQL",
                "environment": null,
                "access": "read",
                "address": "db.internal:5432",
                "database": null,
            })
        );
    }

    #[tokio::test]
    async fn saves_nothing_when_the_user_closes_the_form() {
        let setup = setup(false).await;

        let result = setup.mcp.create_connection(None, "postgres", shop()).await;

        assert!(matches!(result, Err(McpError::NotSaved)), "{result:?}");
        assert!(setup.store.list_connections().await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn asks_the_user_nothing_when_the_connection_cannot_be_saved_anyway() {
        let setup = setup(true).await;
        let cases = [
            ("postgres", ConnectionFields::default()),
            (
                "postgres",
                ConnectionFields {
                    project: Some("nope".to_owned()),
                    ..shop()
                },
            ),
            ("oracle", shop()),
        ];
        for (engine, fields) in cases {
            let result = setup.mcp.create_connection(None, engine, fields).await;

            assert!(result.is_err(), "{engine}: {result:?}");
        }

        assert!(setup.user.asked.lock().await.is_empty());
    }

    #[tokio::test]
    async fn moves_a_connection_into_a_project_and_out_again() {
        let setup = setup(true).await;
        let project = setup.store.create_project("Webshop").await.unwrap();
        let input = new_connection(dbrew_core::Engine::Postgres, shop()).unwrap();
        let connection = setup
            .store
            .create_connection(&input, &ConnectionSecrets::default())
            .await
            .unwrap();

        for (target, expected) in [(project.id.as_str(), Some(&project.id)), (NONE, None)] {
            setup
                .mcp
                .update_connection(None, &connection.id, in_project(target), false)
                .await
                .unwrap();

            let stored = setup.store.connection(&connection.id).await.unwrap();
            assert_eq!(stored.project_id.as_ref(), expected);
        }
    }

    #[tokio::test]
    async fn an_edit_shows_the_user_what_changes() {
        let setup = setup(false).await;
        let mut input = new_connection(dbrew_core::Engine::Postgres, shop()).unwrap();
        input.ai_access = AiAccess::None;
        let connection = setup
            .store
            .create_connection(&input, &ConnectionSecrets::default())
            .await
            .unwrap();
        let fields = ConnectionFields {
            port: Some(6432),
            ..ConnectionFields::default()
        };

        let _ = setup
            .mcp
            .update_connection(Some("claude-code"), &connection.id, fields, false)
            .await;

        let asked = setup.user.asked.lock().await.remove(0);
        assert_eq!(
            (asked.connection_id, asked.connection.ai_access),
            (Some(connection.id), AiAccess::None)
        );
        assert_eq!(
            asked.changes,
            [McpFieldChange {
                label: "Port".to_owned(),
                before: Some("5432".to_owned()),
                after: Some("6432".to_owned()),
            }]
        );
    }

    #[tokio::test]
    async fn an_edit_without_a_change_asks_the_user_nothing() {
        let setup = setup(true).await;
        let input = new_connection(dbrew_core::Engine::Postgres, shop()).unwrap();
        let connection = setup
            .store
            .create_connection(&input, &ConnectionSecrets::default())
            .await
            .unwrap();

        let result = setup
            .mcp
            .update_connection(None, &connection.id, shop(), false)
            .await;

        assert!(matches!(result, Err(McpError::NothingToChange)));
        assert!(setup.user.asked.lock().await.is_empty());
    }

    #[tokio::test]
    async fn logs_who_created_which_connection() {
        let setup = setup(true).await;

        setup
            .mcp
            .create_connection(Some("claude-code"), "postgres", shop())
            .await
            .unwrap();

        let call = last_call(&setup).await;
        assert_eq!(
            (
                call.client.as_deref(),
                call.tool.as_str(),
                call.connection.as_deref(),
                call.statement.as_deref(),
                call.ok,
                call.outcome.as_str(),
            ),
            (
                Some("claude-code"),
                "create_connection",
                Some("Shop"),
                None,
                true,
                "saved by the user"
            )
        );
    }
}
