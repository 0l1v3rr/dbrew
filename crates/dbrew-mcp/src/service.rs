use std::io::ErrorKind;
use std::path::PathBuf;
use std::sync::Arc;

use dbrew_core::{McpSettings, McpStatus};
use dbrew_drivers::Sessions;
use dbrew_store::{Store, StoreError};
use tokio::sync::Mutex;

use crate::approvals::{APPROVAL_TIMEOUT, Approvals, McpEvent};
use crate::server::{ServerHandle, serve};
use crate::tools::Mcp;

#[derive(Default)]
struct Server {
    handle: Option<ServerHandle>,
    /// The port the running server was asked to take.
    asked_port: Option<u16>,
    error: Option<String>,
}

/// The MCP server as the app runs it: started and stopped to match the saved settings.
pub struct McpService {
    name: &'static str,
    default_port: u16,
    store: Store,
    mcp: Arc<Mcp>,
    approvals: Arc<Approvals>,
    server: Mutex<Server>,
}

impl McpService {
    /// `name` and `default_port` differ between the installed app and a dev build, so both can
    /// run side by side. The images of diagrams go to `diagrams`. `notify` tells the app what it
    /// has to show.
    pub fn new(
        store: Store,
        app_sessions: Sessions,
        name: &'static str,
        default_port: u16,
        diagrams: PathBuf,
        notify: impl Fn(McpEvent) + Send + Sync + 'static,
    ) -> Self {
        let approvals = Arc::new(Approvals::new(APPROVAL_TIMEOUT, notify));
        let mcp = Mcp::new(store.clone(), app_sessions, approvals.clone(), diagrams);
        Self {
            name,
            default_port,
            store,
            mcp: Arc::new(mcp),
            approvals,
            server: Mutex::default(),
        }
    }

    pub fn mcp(&self) -> &Mcp {
        &self.mcp
    }

    pub fn approvals(&self) -> &Approvals {
        &self.approvals
    }

    pub async fn status(&self) -> Result<McpStatus, StoreError> {
        let settings = self.store.mcp_settings().await?;
        Ok(self.describe(settings, &*self.server.lock().await))
    }

    /// Saves the settings and makes the server match them.
    pub async fn configure(&self, settings: McpSettings) -> Result<McpStatus, StoreError> {
        self.store.set_mcp_settings(settings).await?;
        self.apply().await
    }

    /// Starts, stops or moves the server so that it matches the saved settings. A server that
    /// cannot start is not an error here: the status says why.
    pub async fn apply(&self) -> Result<McpStatus, StoreError> {
        let settings = self.store.mcp_settings().await?;
        let port = self.port(settings);
        let mut server = self.server.lock().await;

        let wanted = settings.enabled.then_some(port);
        if server.handle.is_none() || server.asked_port != wanted {
            if let Some(handle) = server.handle.take() {
                handle.stop().await;
            }
            server.asked_port = None;
            server.error = None;
            if settings.enabled {
                match self.start(port).await {
                    Ok(handle) => {
                        server.handle = Some(handle);
                        server.asked_port = wanted;
                    }
                    Err(error) => server.error = Some(error),
                }
            }
        }
        Ok(self.describe(settings, &server))
    }

    /// A server that cannot start is no error of the app: the status says why.
    async fn start(&self, port: u16) -> Result<ServerHandle, String> {
        // The token exists before the first client can ask for it.
        self.store
            .mcp_token_hash()
            .await
            .map_err(|error| error.to_string())?;
        serve(Arc::clone(&self.mcp), port)
            .await
            .map_err(|error| match error.kind() {
                ErrorKind::AddrInUse => {
                    format!("Port {port} is already in use. Pick another port.")
                }
                _ => error.to_string(),
            })
    }

    fn port(&self, settings: McpSettings) -> u16 {
        settings
            .port
            .filter(|port| *port != 0)
            .unwrap_or(self.default_port)
    }

    fn describe(&self, settings: McpSettings, server: &Server) -> McpStatus {
        McpStatus {
            name: self.name.to_owned(),
            enabled: settings.enabled,
            port: server
                .handle
                .as_ref()
                .map_or_else(|| self.port(settings), ServerHandle::port),
            running: server.handle.is_some(),
            error: server.error.clone(),
        }
    }
}

#[cfg(test)]
mod tests {
    use dbrew_store::MemorySecrets;
    use tokio::net::TcpListener;

    use super::*;

    /// A service whose default port is 0: the system picks a free one.
    async fn service() -> McpService {
        let store = Store::in_memory(Arc::new(MemorySecrets::default()))
            .await
            .unwrap();
        McpService::new(
            store,
            Sessions::default(),
            "dbrew-test",
            0,
            PathBuf::new(),
            |_| (),
        )
    }

    async fn reachable(port: u16) -> bool {
        tokio::net::TcpStream::connect(("127.0.0.1", port))
            .await
            .is_ok()
    }

    #[tokio::test]
    async fn runs_from_the_start_because_the_server_is_on_by_default() {
        let service = service().await;

        let status = service.apply().await.unwrap();

        assert_eq!(
            (
                status.name.as_str(),
                status.running,
                reachable(status.port).await
            ),
            ("dbrew-test", true, true)
        );
    }

    #[tokio::test]
    async fn stops_when_it_is_switched_off() {
        let service = service().await;
        let port = service.apply().await.unwrap().port;

        let status = service
            .configure(McpSettings {
                enabled: false,
                port: None,
            })
            .await
            .unwrap();

        assert_eq!((status.running, reachable(port).await), (false, false));
    }

    #[tokio::test]
    async fn moves_to_the_port_the_user_picked() {
        let service = service().await;
        service.apply().await.unwrap();
        let free = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let picked = free.local_addr().unwrap().port();
        drop(free);

        let status = service
            .configure(McpSettings {
                enabled: true,
                port: Some(picked),
            })
            .await
            .unwrap();

        assert_eq!(
            (status.running, status.port, reachable(picked).await),
            (true, picked, true)
        );
    }

    #[tokio::test]
    async fn says_when_the_port_is_taken() {
        let service = service().await;
        let taken = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = taken.local_addr().unwrap().port();

        let status = service
            .configure(McpSettings {
                enabled: true,
                port: Some(port),
            })
            .await
            .unwrap();

        assert_eq!(
            (status.running, status.error),
            (
                false,
                Some(format!("Port {port} is already in use. Pick another port."))
            )
        );
    }

    #[tokio::test]
    async fn keeps_running_when_the_settings_did_not_change() {
        let service = service().await;
        let first = service.apply().await.unwrap();

        let second = service.apply().await.unwrap();

        assert_eq!((second.running, reachable(first.port).await), (true, true));
    }
}
