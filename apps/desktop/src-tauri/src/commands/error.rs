use serde::Serialize;
use specta::Type;

#[derive(Debug, Serialize, Type)]
pub struct CommandError {
    message: String,
}

impl From<dbrew_store::StoreError> for CommandError {
    fn from(error: dbrew_store::StoreError) -> Self {
        Self {
            message: error.to_string(),
        }
    }
}
