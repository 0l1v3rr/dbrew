use serde::{Deserialize, Serialize};
use specta::Type;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub url: Option<String>,
    pub icon: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionGroup {
    pub project_id: Option<String>,
    pub connection_ids: Vec<String>,
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
#[error("Project name is required")]
pub struct EmptyProjectName;

pub fn project_name(name: &str) -> Result<&str, EmptyProjectName> {
    let name = name.trim();
    if name.is_empty() {
        return Err(EmptyProjectName);
    }
    Ok(name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trims_the_project_name() {
        assert_eq!(project_name("  Shop "), Ok("Shop"));
    }

    #[test]
    fn rejects_a_blank_project_name() {
        assert_eq!(project_name("   "), Err(EmptyProjectName));
    }
}
