//! The MCP server of DBrew (D-041): four tools over the connections the user saved, each call
//! checked against the AI access of its connection and written to the activity log.

mod approvals;
mod result_text;
mod schema_text;
mod server;
mod service;
mod tools;

pub use approvals::{APPROVAL_TIMEOUT, Approvals};
pub use server::{ServerHandle, serve};
pub use service::McpService;
pub use tools::{ApprovalRequest, Approver, Mcp, McpError, QUERY_TIMEOUT};
