pub mod access;
pub mod connection;
pub mod engine;
pub mod favicon;
pub mod icon_file;
pub mod key;
pub mod mcp;
pub mod project;
pub mod query;
pub mod schema;
pub mod settings;
pub mod structure;
pub mod table;

pub use access::{
    AccessCell, AccessChange, AccessGrid, AccessRow, DatabaseUser, GrantChange, GrantTarget,
    NewPassword, Privilege, UserInput, UserList, UserSupport,
};
pub use connection::{
    Connection, ConnectionConfig, ConnectionInput, ConnectionSecrets, ConnectionTest, Endpoint,
    Environment, FieldValue, FileEndpoint, InvalidConnection, SSH_PASSPHRASE, SSH_PASSWORD,
    ServerEndpoint, SshAuth, SshTunnel, UnknownEnvironment,
};
pub use engine::{
    AuthMethod, ChoiceOption, EndpointSpec, Engine, EngineInfo, EngineSpec, Field, FieldKind,
    QueryLanguage, UnknownEngine,
};
pub use favicon::{FaviconError, fetch_favicon};
pub use icon_file::{IconFileError, read_icon_file};
pub use key::{EntryChange, KeyChange, KeyContent, KeyEntry, KeyKind, KeyPage, KeyQuery, KeyValue};
pub use mcp::{
    AiAccess, McpApproval, McpCall, McpConnectionDraft, McpDiagram, McpDrawing, McpFieldChange,
    McpLogEntry, McpSettings, McpStatus, UnknownAiAccess,
};
pub use project::{ConnectionGroup, EmptyProjectName, Project, project_name};
pub use query::{QueryColumn, QueryResult};
pub use schema::{
    ColumnDetails, ColumnKey, DataKind, ForeignKey, SchemaNode, SchemaNodeKind, TableDetails,
};
pub use settings::{
    DiagramPoint, Preferences, SavedTab, SavedTabs, SchemaSection, Theme, UnknownTheme,
};
pub use structure::{
    CheckStructure, ColumnInput, ColumnStructure, ColumnUse, DatabaseEncoding, DatabaseOptions,
    EnumType, ForeignKeyInput, ForeignKeyStructure, IndexInput, IndexKind, IndexStructure,
    Property, ReferentialAction, RelationKind, RelationSummary, Routine, RoutineKind,
    SchemaObjects, SchemaStructure, StructureChange, StructureSupport, TableStructure, Trigger,
    TriggerFunction,
};
pub use table::{
    ReadOnlyReason, RowChange, TableColumn, TablePage, TableQuery, TableRow, TableSort,
};
