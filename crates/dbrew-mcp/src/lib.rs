//! The MCP server of DBrew (D-041): tools over the connections and projects the user saved. A call
//! on a database is checked against the AI access of its connection, a connection is saved only by
//! the user (D-048), and every call is written to the activity log.

mod approvals;
mod connection_draft;
mod diagram;
mod result_text;
mod schema_text;
mod server;
mod service;
mod tools;
mod workspace;

pub use approvals::{APPROVAL_TIMEOUT, Approvals, McpEvent};
pub use connection_draft::ConnectionFields;
pub use server::{ServerHandle, serve};
pub use service::McpService;
pub use tools::{
    AppUi, ApprovalRequest, Diagram, DiagramRequest, DraftAnswer, DraftRequest, Mcp, McpError,
    QUERY_TIMEOUT,
};
pub use workspace::ProjectFields;
