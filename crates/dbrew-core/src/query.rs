use serde::Serialize;
use specta::Type;

use crate::DataKind;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct QueryColumn {
    pub name: String,
    pub data_type: String,
    pub kind: DataKind,
}

/// What a run of SQL gave back: the rows of its last statement that returned any, every value as
/// the text the engine shows for it. `columns` is empty when no statement returned rows.
/// `rows_affected` adds up the statements that returned none.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct QueryResult {
    pub columns: Vec<QueryColumn>,
    pub rows: Vec<Vec<Option<String>>>,
    /// The statement returned more than `MAX_ROWS` rows; the rest were left out.
    pub truncated: bool,
    pub rows_affected: u32,
}

impl QueryResult {
    pub const MAX_ROWS: usize = 10_000;
}
