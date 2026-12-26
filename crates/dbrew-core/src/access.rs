use std::fmt;

use serde::{Deserialize, Serialize};
use specta::Type;

use crate::Property;

/// A login or role of a server. `id` is the name its driver finds it by.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseUser {
    pub id: String,
    pub name: String,
    /// Where it may connect from, for an engine where that is part of the user.
    pub host: Option<String>,
    /// A set of permissions to give to users, not somebody who logs in.
    pub role: bool,
    /// The user of this connection.
    pub current: bool,
    /// It came with the server.
    pub system: bool,
    pub superuser: bool,
    pub can_log_in: bool,
    pub create_databases: bool,
    pub create_users: bool,
    /// When its password stops working, as the engine writes a time.
    pub expires: Option<String>,
    pub connection_limit: Option<i32>,
    pub properties: Vec<Property>,
    /// The ids of the roles it was given.
    pub member_of: Vec<String>,
    pub can_edit: bool,
    pub can_drop: bool,
    /// The user of this connection may give it to others and take it away.
    pub can_grant: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UserList {
    pub users: Vec<DatabaseUser>,
    pub can_create: bool,
    pub support: UserSupport,
}

/// What an engine knows about a user, so the UI offers only that without knowing the engine.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UserSupport {
    /// A user has a host it connects from.
    pub hosts: bool,
    /// A password can stop working at a date.
    pub expiry: bool,
    /// The user of this connection can make others superusers.
    pub superuser: bool,
    /// A drop can hand over what the user owns and take back its permissions first.
    pub release: bool,
}

/// What a permission is about. Schemas and tables are the ids of their schema nodes.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize, Type)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum GrantTarget {
    /// Every database of the server.
    Server,
    /// The database of the connection.
    Database,
    Schema {
        schema: String,
    },
    /// The tables the user of the connection creates in the schema from now on.
    FutureTables {
        schema: String,
    },
    Table {
        table: String,
    },
}

/// A permission as SQL names it: "SELECT", "CREATE VIEW".
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
pub struct Privilege {
    pub name: &'static str,
    pub hint: &'static str,
}

/// Who may do what: the users of one table, or the places of one user.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AccessGrid {
    /// The columns.
    pub privileges: Vec<Privilege>,
    pub rows: Vec<AccessRow>,
    /// The schema of the tables, where a user needs a permission on it to reach them.
    pub gate: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AccessRow {
    /// The id of the user.
    pub user: String,
    /// It is the user of this connection.
    pub current: bool,
    pub target: GrantTarget,
    /// What tells the row from the others: the user, or the target.
    pub name: String,
    pub detail: Option<String>,
    /// The user cannot reach the table, whatever it was granted on it: see `AccessGrid::gate`.
    pub gated: bool,
    /// One for every privilege the target knows.
    pub cells: Vec<AccessCell>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct AccessCell {
    pub privilege: &'static str,
    /// Granted on the target to the user itself, so it can be taken away here.
    pub granted: bool,
    /// The user may grant it to others.
    pub grantable: bool,
    /// Where else it comes from: a role, a wider grant, being the owner.
    pub via: Vec<String>,
    /// The user of this connection may change it, as far as the engine can tell.
    pub can_change: bool,
}

/// A password on its way to the server. It never shows up in a log or an error.
#[derive(Clone, PartialEq, Eq, Deserialize, Type)]
pub struct NewPassword(String);

impl NewPassword {
    /// What stands for a password in the SQL the user reads.
    pub const MASK: &'static str = "********";

    pub fn new(password: impl Into<String>) -> Self {
        Self(password.into())
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for NewPassword {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(Self::MASK)
    }
}

/// A user as the form fills it in. What the engine does not know (`UserSupport`) is left out.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UserInput {
    pub name: String,
    pub host: Option<String>,
    /// Creates a role: a name that takes permissions and nothing else. Counts only for a new one.
    pub role: bool,
    /// None keeps the password as it is.
    pub password: Option<NewPassword>,
    pub can_log_in: bool,
    pub expires: Option<String>,
    pub connection_limit: Option<i32>,
    pub create_databases: bool,
    pub create_users: bool,
    pub superuser: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct GrantChange {
    pub user: String,
    pub target: GrantTarget,
    pub privileges: Vec<String>,
    /// Grants the privileges, or takes them away.
    pub grant: bool,
}

/// A change to the users of a server or to what they may do. Users are the ids of `DatabaseUser`.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum AccessChange {
    CreateUser {
        user: UserInput,
    },
    /// Changes `user` into `to`: only what differs from the user as it is.
    EditUser {
        user: String,
        to: UserInput,
    },
    /// With `release`, what it owns in this database goes to the user of the connection and its
    /// permissions there are taken back first.
    DropUser {
        user: String,
        release: bool,
    },
    SetGrants {
        changes: Vec<GrantChange>,
        /// Also lets the users who get a permission on a table reach its schema.
        open_gate: bool,
    },
    /// Gives and takes away roles.
    SetRoles {
        user: String,
        grant: Vec<String>,
        revoke: Vec<String>,
    },
}

impl AccessChange {
    /// The same change without the password, to write the SQL the user reads.
    pub fn masked(&self) -> Self {
        let mut change = self.clone();
        if let Self::CreateUser { user } | Self::EditUser { to: user, .. } = &mut change
            && user.password.is_some()
        {
            user.password = Some(NewPassword::new(NewPassword::MASK));
        }
        change
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn create_user() -> AccessChange {
        serde_json::from_value(serde_json::json!({
            "kind": "createUser",
            "user": {
                "name": "app", "host": null, "role": false, "password": "s3cret",
                "canLogIn": true, "expires": null, "connectionLimit": null,
                "createDatabases": false, "createUsers": false, "superuser": false
            }
        }))
        .unwrap()
    }

    #[test]
    fn never_prints_a_password() {
        let printed = format!("{:?}", create_user());

        assert!(!printed.contains("s3cret"), "{printed}");
    }

    #[test]
    fn masks_the_password_and_keeps_the_rest() {
        let AccessChange::CreateUser { user } = create_user().masked() else {
            panic!("another change");
        };

        assert_eq!(
            (
                user.name.as_str(),
                user.password.as_ref().map(NewPassword::as_str)
            ),
            ("app", Some(NewPassword::MASK))
        );
    }
}
