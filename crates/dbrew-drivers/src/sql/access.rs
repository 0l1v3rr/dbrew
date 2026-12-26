//! What the engines share of users and permissions: where a permission comes from, given every
//! grant and role, and how the changes of a grid become few statements.

use std::collections::{HashMap, HashSet};

use dbrew_core::{AccessCell, AccessRow, GrantChange, GrantTarget, Privilege};

use crate::DriverError;

pub(crate) const NOTHING_CHANGED: DriverError = DriverError::InvalidChange("nothing was changed");
/// What an engine without users answers.
pub(crate) const NO_USERS: DriverError = DriverError::InvalidChange("this database has no users");
pub(crate) const NO_SUCH_TARGET: DriverError =
    DriverError::InvalidChange("this database has no permissions of that kind");

/// A user or role as the permissions see it.
pub(crate) struct Member {
    pub id: String,
    pub name: String,
    pub superuser: bool,
    /// The ids of the roles whose permissions it has too.
    pub inherits: Vec<String>,
}

/// A row of an access list: `grantee` has `privilege` on `place`.
pub(crate) struct Grant {
    pub grantee: String,
    pub place: String,
    pub privilege: String,
    pub grantable: bool,
    /// Why a plain revoke does not take it away, in words for the user: "owner".
    pub fixed: Option<String>,
}

/// Something permissions are granted on.
pub(crate) struct Place {
    pub id: String,
    pub target: GrantTarget,
    pub name: String,
    pub detail: Option<String>,
    pub privileges: Vec<Privilege>,
    /// The wider places whose grants count here too, with their name for the user.
    pub above: Vec<(String, String)>,
    /// The privileges the user of the connection may change here.
    pub changeable: HashSet<String>,
}

struct Held {
    grantable: bool,
    fixed: Option<String>,
}

/// Every grant and role, to look up what a user may do and why.
pub(crate) struct Access {
    members: HashMap<String, Member>,
    grants: HashMap<(String, String, String), Vec<Held>>,
    /// The id of the role that everybody is in.
    everyone: &'static str,
    /// The id of the user of the connection.
    current: String,
}

impl Access {
    pub(crate) fn new(
        members: impl IntoIterator<Item = Member>,
        grants: impl IntoIterator<Item = Grant>,
        everyone: &'static str,
        current: impl Into<String>,
    ) -> Self {
        let mut held: HashMap<_, Vec<Held>> = HashMap::new();
        for grant in grants {
            held.entry((grant.grantee, grant.place, grant.privilege))
                .or_default()
                .push(Held {
                    grantable: grant.grantable,
                    fixed: grant.fixed,
                });
        }
        Self {
            members: members
                .into_iter()
                .map(|member| (member.id.clone(), member))
                .collect(),
            grants: held,
            everyone,
            current: current.into(),
        }
    }

    fn held(&self, grantee: &str, place: &str, privilege: &str) -> &[Held] {
        let key = (grantee.to_owned(), place.to_owned(), privilege.to_owned());
        self.grants.get(&key).map_or(&[], Vec::as_slice)
    }

    fn name<'a>(&'a self, id: &'a str) -> &'a str {
        self.members.get(id).map_or(id, |member| &member.name)
    }

    /// The user and every role it is in, also through other roles; the user comes first.
    pub(crate) fn roles_of<'a>(&'a self, user: &'a str) -> Vec<&'a str> {
        let mut found = vec![user];
        let mut next = 0;
        while let Some(&id) = found.get(next) {
            next += 1;
            for role in self.members.get(id).into_iter().flat_map(|m| &m.inherits) {
                if !found.contains(&role.as_str()) {
                    found.push(role);
                }
            }
        }
        if !found.contains(&self.everyone) {
            found.push(self.everyone);
        }
        found
    }

    /// Whether the user has the privilege on the place, wherever it comes from.
    pub(crate) fn allows(
        &self,
        user: &str,
        place: &str,
        above: &[(String, String)],
        privilege: &str,
    ) -> bool {
        self.roles_of(user).iter().any(|grantee| {
            !self.held(grantee, place, privilege).is_empty()
                || above
                    .iter()
                    .any(|(wider, _)| !self.held(grantee, wider, privilege).is_empty())
        })
    }

    pub(crate) fn cells(&self, user: &str, place: &Place) -> Vec<AccessCell> {
        let roles = self.roles_of(user);
        let superuser = self
            .members
            .get(user)
            .is_some_and(|member| member.superuser);
        place
            .privileges
            .iter()
            .map(|privilege| {
                let own = self.held(user, &place.id, privilege.name);
                let mut via: Vec<String> = Vec::new();
                let mut add = |source: String| {
                    if !via.contains(&source) {
                        via.push(source);
                    }
                };
                if superuser {
                    add("superuser".to_owned());
                }
                for held in own {
                    if let Some(reason) = &held.fixed {
                        add(reason.clone());
                    }
                }
                for role in &roles {
                    let is_user = *role == user;
                    if !is_user && !self.held(role, &place.id, privilege.name).is_empty() {
                        add(self.name(role).to_owned());
                    }
                    for (wider, label) in &place.above {
                        for held in self.held(role, wider, privilege.name) {
                            let label = held.fixed.as_ref().unwrap_or(label);
                            add(if is_user {
                                label.clone()
                            } else {
                                format!("{} on {label}", self.name(role))
                            });
                        }
                    }
                }
                AccessCell {
                    privilege: privilege.name,
                    granted: own.iter().any(|held| held.fixed.is_none()),
                    grantable: own.iter().any(|held| held.grantable),
                    via,
                    can_change: place.changeable.contains(privilege.name),
                }
            })
            .collect()
    }

    /// The row of a place in the grid of a user.
    pub(crate) fn row(&self, user: &str, place: &Place, gated: bool) -> AccessRow {
        AccessRow {
            user: user.to_owned(),
            current: user == self.current,
            target: place.target.clone(),
            name: place.name.clone(),
            detail: place.detail.clone(),
            gated,
            cells: self.cells(user, place),
        }
    }
}

/// The names of the privileges, for SQL: only ones the target knows, never what the caller sent.
pub(crate) fn known_privileges(
    names: &[String],
    known: &[Privilege],
) -> Result<String, DriverError> {
    let picked: Vec<&str> = known
        .iter()
        .map(|privilege| privilege.name)
        .filter(|name| names.iter().any(|picked| picked == name))
        .collect();
    if picked.is_empty() || picked.len() < names.len() {
        return Err(DriverError::InvalidChange(
            "this permission does not exist here",
        ));
    }
    Ok(picked.join(", "))
}

/// Changes that differ only in their target, together: the first one, and all targets. What is
/// taken away comes first.
pub(crate) fn by_user_and_privileges(
    changes: &[GrantChange],
) -> Vec<(&GrantChange, Vec<&GrantTarget>)> {
    let mut groups: Vec<(&GrantChange, Vec<&GrantTarget>)> = Vec::new();
    for change in changes {
        let same = groups.iter_mut().find(|(first, _)| {
            first.user == change.user
                && first.grant == change.grant
                && first.privileges == change.privileges
        });
        match same {
            Some((_, targets)) => targets.push(&change.target),
            None => groups.push((change, vec![&change.target])),
        }
    }
    groups.sort_by_key(|(first, _)| first.grant);
    groups
}

#[cfg(test)]
mod tests {
    use super::*;

    const SELECT: Privilege = Privilege {
        name: "SELECT",
        hint: "",
    };

    fn member(id: &str, inherits: &[&str]) -> Member {
        Member {
            id: id.to_owned(),
            name: id.to_owned(),
            superuser: false,
            inherits: inherits.iter().map(|&role| role.to_owned()).collect(),
        }
    }

    fn grant(grantee: &str, place: &str, fixed: Option<&str>) -> Grant {
        Grant {
            grantee: grantee.to_owned(),
            place: place.to_owned(),
            privilege: "SELECT".to_owned(),
            grantable: false,
            fixed: fixed.map(str::to_owned),
        }
    }

    fn orders() -> Place {
        Place {
            id: "orders".to_owned(),
            target: GrantTarget::Table {
                table: "orders".to_owned(),
            },
            name: "orders".to_owned(),
            detail: None,
            privileges: vec![SELECT],
            above: vec![("shop".to_owned(), "shop.*".to_owned())],
            changeable: HashSet::new(),
        }
    }

    fn cell(members: Vec<Member>, grants: Vec<Grant>) -> (bool, Vec<String>) {
        let access = Access::new(members, grants, "PUBLIC", "dbrew");
        let cell = access.cells("app", &orders()).remove(0);
        (cell.granted, cell.via)
    }

    #[test]
    fn tells_a_grant_of_the_user_from_every_other_source() {
        let cases = [
            ("nothing", vec![], vec![], false, vec![]),
            (
                "its own",
                vec![],
                vec![grant("app", "orders", None)],
                true,
                vec![],
            ),
            (
                "the owner",
                vec![],
                vec![grant("app", "orders", Some("owner"))],
                false,
                vec!["owner"],
            ),
            (
                "a role of a role",
                vec![member("app", &["staff"]), member("staff", &["readers"])],
                vec![grant("readers", "orders", None)],
                false,
                vec!["readers"],
            ),
            (
                "everybody",
                vec![],
                vec![grant("PUBLIC", "orders", None)],
                false,
                vec!["PUBLIC"],
            ),
            (
                "a wider grant",
                vec![],
                vec![grant("app", "shop", None)],
                false,
                vec!["shop.*"],
            ),
            (
                "a wider grant of a role, next to its own",
                vec![member("app", &["readers"])],
                vec![
                    grant("app", "orders", None),
                    grant("readers", "shop", Some("sh%.*")),
                ],
                true,
                vec!["readers on sh%.*"],
            ),
        ];

        for (name, members, grants, granted, via) in cases {
            let via: Vec<String> = via.into_iter().map(str::to_owned).collect();
            assert_eq!(cell(members, grants), (granted, via), "{name}");
        }
    }

    #[test]
    fn survives_roles_that_contain_each_other() {
        let access = Access::new(
            [member("a", &["b"]), member("b", &["a"])],
            Vec::new(),
            "PUBLIC",
            "a",
        );

        assert_eq!(access.roles_of("a"), ["a", "b", "PUBLIC"]);
    }

    #[test]
    fn refuses_a_privilege_the_target_does_not_know() {
        let known = [SELECT];

        for names in [
            vec![],
            vec!["SELECT; DROP TABLE orders"],
            vec!["SELECT", "X"],
        ] {
            let names: Vec<String> = names.into_iter().map(str::to_owned).collect();
            assert!(known_privileges(&names, &known).is_err(), "{names:?}");
        }
    }
}
