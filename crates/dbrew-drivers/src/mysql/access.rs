use std::collections::{BTreeSet, HashMap, HashSet};

use dbrew_core::{
    AccessChange, AccessGrid, DatabaseUser, GrantChange, GrantTarget, Privilege, UserInput,
    UserList, UserSupport,
};
use sqlx::MySqlPool;

use super::structure::DDL;
use super::{Flavor, error_number, quote, split_table_id, table_id};
use crate::DriverError;
use crate::sql::access::{
    Access, Grant, Member, NO_SUCH_TARGET, NOTHING_CHANGED, Place, by_user_and_privileges,
    known_privileges,
};
use crate::sql::unquote;

/// What the server answers for a table the account may not read.
const TABLE_DENIED: u16 = 1142;

const FORBIDDEN: DriverError = DriverError::Forbidden(
    "this database user may not see the users of the server: that takes SELECT on the mysql database",
);

/// The role of everybody in MariaDB, as the catalog writes a role. MySQL has none.
const PUBLIC: &str = "'PUBLIC'@''";

const SERVER: &str = "*.*";

const fn privilege(name: &'static str, hint: &'static str) -> Privilege {
    Privilege { name, hint }
}

/// What can be granted on a table. The wider places take `ROUTINES` too.
const TABLE: &[Privilege] = &[
    privilege("SELECT", "Read rows"),
    privilege("INSERT", "Add rows"),
    privilege("UPDATE", "Change rows"),
    privilege("DELETE", "Delete rows"),
    privilege("CREATE", "Create the table, or databases and tables"),
    privilege("ALTER", "Change the structure"),
    privilege("DROP", "Drop and truncate"),
    privilege("INDEX", "Create and drop indexes"),
    privilege("REFERENCES", "Create foreign keys that point here"),
    privilege("TRIGGER", "Create, drop and run triggers"),
    privilege("CREATE VIEW", "Create views"),
    privilege("SHOW VIEW", "See how a view is written"),
];

const ROUTINES: &[Privilege] = &[
    privilege("EXECUTE", "Run functions and procedures"),
    privilege("CREATE ROUTINE", "Create functions and procedures"),
    privilege("ALTER ROUTINE", "Change and drop functions and procedures"),
    privilege("EVENT", "Create, change and drop events"),
    privilege("LOCK TABLES", "Lock tables that can be read"),
    privilege("CREATE TEMPORARY TABLES", "Create temporary tables"),
];

// MySQL creates a role as a locked account without a password.
const USERS_MYSQL: &str = "SELECT u.User AS name, u.Host AS host, \
            u.account_locked = 'Y' AS locked, \
            u.account_locked = 'Y' AND COALESCE(u.authentication_string, '') = '' AS is_role, \
            CAST(u.max_user_connections AS SIGNED) AS connection_limit, \
            u.Create_priv = 'Y' AS creates_databases, u.Create_user_priv = 'Y' AS creates_users, \
            u.Super_priv = 'Y' AS superuser, u.User LIKE 'mysql.%' AS is_system, \
            CAST(NULL AS CHAR) AS default_role \
     FROM mysql.user u ORDER BY u.User, u.Host";

const USERS_MARIADB: &str = "SELECT u.User AS name, u.Host AS host, \
            COALESCE(JSON_VALUE(p.Priv, '$.account_locked'), 0) = 1 AS locked, \
            u.is_role = 'Y' AS is_role, \
            CAST(u.max_user_connections AS SIGNED) AS connection_limit, \
            u.Create_priv = 'Y' AS creates_databases, u.Create_user_priv = 'Y' AS creates_users, \
            u.Super_priv = 'Y' AS superuser, \
            u.User = 'mariadb.sys' OR (u.User = 'PUBLIC' AND u.is_role = 'Y') AS is_system, \
            NULLIF(u.default_role, '') AS default_role \
     FROM mysql.user u \
     LEFT JOIN mysql.global_priv p ON p.User = u.User AND p.Host = u.Host \
     ORDER BY u.User, u.Host";

const ROLES_MYSQL: &str = "SELECT TO_USER AS member, TO_HOST AS member_host, \
            FROM_USER AS role, FROM_HOST AS role_host, WITH_ADMIN_OPTION = 'Y' AS admin \
     FROM mysql.role_edges ORDER BY FROM_USER, FROM_HOST";

const ROLES_MARIADB: &str = "SELECT User AS member, Host AS member_host, Role AS role, \
            '' AS role_host, Admin_option = 'Y' AS admin \
     FROM mysql.roles_mapping ORDER BY Role";

// On everything, on the schema (a grant names it as a pattern) and on its tables.
const GRANTS: &str = "SELECT GRANTEE AS grantee, NULL AS pattern, NULL AS table_name, \
            PRIVILEGE_TYPE AS privilege, IS_GRANTABLE = 'YES' AS grantable \
     FROM information_schema.USER_PRIVILEGES \
     UNION ALL \
     SELECT GRANTEE, TABLE_SCHEMA, NULL, PRIVILEGE_TYPE, IS_GRANTABLE = 'YES' \
     FROM information_schema.SCHEMA_PRIVILEGES WHERE ? LIKE TABLE_SCHEMA \
     UNION ALL \
     SELECT GRANTEE, TABLE_SCHEMA, TABLE_NAME, PRIVILEGE_TYPE, IS_GRANTABLE = 'YES' \
     FROM information_schema.TABLE_PRIVILEGES WHERE TABLE_SCHEMA = ?";

const TABLES: &str = "SELECT TABLE_NAME AS name, \
            TABLE_TYPE IN ('VIEW', 'SYSTEM VIEW') AS is_view \
     FROM information_schema.TABLES WHERE TABLE_TYPE <> 'SEQUENCE' AND TABLE_SCHEMA = ? \
     ORDER BY TABLE_NAME";

const SCHEMA_EXISTS: &str =
    "SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?";

#[derive(sqlx::FromRow)]
struct UserRow {
    name: String,
    host: String,
    locked: bool,
    is_role: bool,
    connection_limit: i64,
    creates_databases: bool,
    creates_users: bool,
    superuser: bool,
    is_system: bool,
    default_role: Option<String>,
}

#[derive(sqlx::FromRow)]
struct RoleRow {
    member: String,
    member_host: String,
    role: String,
    role_host: String,
    admin: bool,
}

#[derive(sqlx::FromRow)]
struct GrantRow {
    grantee: String,
    pattern: Option<String>,
    table_name: Option<String>,
    privilege: String,
    grantable: bool,
}

#[derive(sqlx::FromRow)]
struct TableRow {
    name: String,
    is_view: bool,
}

/// An account as `information_schema` names a grantee. It only finds the account again and never
/// becomes SQL.
fn account_id(name: &str, host: &str) -> String {
    format!("'{name}'@'{host}'")
}

/// An account as SQL names it.
fn account(name: &str, host: Option<&str>) -> String {
    match host {
        Some(host) => format!("{}@{}", DDL.literal(name), DDL.literal(host)),
        None => DDL.literal(name),
    }
}

fn ident(user: &DatabaseUser) -> String {
    if user.id == PUBLIC {
        "PUBLIC".to_owned()
    } else {
        account(&user.name, user.host.as_deref())
    }
}

/// `_` and `%` in the name of a schema are wildcards in a grant.
fn escaped(schema: &str) -> String {
    schema
        .replace('\\', "\\\\")
        .replace('_', "\\_")
        .replace('%', "\\%")
}

fn is_exactly(pattern: &str, schema: &str) -> bool {
    pattern == schema || pattern == escaped(schema)
}

struct Accounts {
    list: UserList,
    /// The id of the default role of the users that have one (MariaDB, which takes only one).
    default_roles: HashMap<String, String>,
    current: String,
}

impl Accounts {
    fn find(&self, id: &str) -> Result<&DatabaseUser, DriverError> {
        self.list
            .users
            .iter()
            .find(|user| user.id == id)
            .ok_or_else(|| DriverError::UnknownUser(id.to_owned()))
    }

    fn members(&self) -> impl Iterator<Item = Member> {
        self.list.users.iter().map(|user| Member {
            id: user.id.clone(),
            name: user.name.clone(),
            superuser: false,
            inherits: user.member_of.clone(),
        })
    }
}

async fn accounts(pool: &MySqlPool, flavor: Flavor) -> Result<Accounts, DriverError> {
    let (users, roles) = match flavor {
        Flavor::Mysql => (USERS_MYSQL, ROLES_MYSQL),
        Flavor::Mariadb => (USERS_MARIADB, ROLES_MARIADB),
    };
    let rows: Vec<UserRow> = sqlx::query_as(users)
        .fetch_all(pool)
        .await
        .map_err(|error| match error_number(&error) {
            Some(TABLE_DENIED) => FORBIDDEN,
            _ => error.into(),
        })?;
    // A server from before roles has no such table.
    let roles: Vec<RoleRow> = sqlx::query_as(roles)
        .fetch_all(pool)
        .await
        .unwrap_or_default();
    let (current, read_only): (String, bool) = sqlx::query_as("SELECT CURRENT_USER(), @@read_only")
        .fetch_one(pool)
        .await?;
    let current = current.rsplit_once('@').map_or_else(
        || account_id(&current, ""),
        |(name, host)| account_id(name, host),
    );
    let grants_roles: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM information_schema.USER_PRIVILEGES \
         WHERE PRIVILEGE_TYPE = 'ROLE_ADMIN' AND GRANTEE = ?",
    )
    .bind(&current)
    .fetch_one(pool)
    .await?;

    let mut member_of: HashMap<String, Vec<String>> = HashMap::new();
    let mut given = HashSet::new();
    let mut administers = HashSet::new();
    for row in roles {
        let member = account_id(&row.member, &row.member_host);
        let role = account_id(&row.role, &row.role_host);
        if row.admin && member == current {
            administers.insert(role.clone());
        }
        given.insert(role.clone());
        member_of.entry(member).or_default().push(role);
    }
    let me = rows
        .iter()
        .find(|row| account_id(&row.name, &row.host) == current);
    let superuser = me.is_some_and(|row| row.superuser);
    let writable = !read_only || superuser;
    // What comes through a role is not in the row, so then the server has the last word.
    let manages =
        writable && (me.is_some_and(|row| row.creates_users) || member_of.contains_key(&current));
    let default_roles = rows
        .iter()
        .filter_map(|row| {
            let role = row.default_role.as_deref()?;
            Some((account_id(&row.name, &row.host), account_id(role, "")))
        })
        .collect();
    let users = rows
        .into_iter()
        .map(|row| {
            let id = account_id(&row.name, &row.host);
            let role = row.is_role || given.contains(&id);
            let is_current = id == current;
            // A MariaDB role has nothing but permissions, not even a new name.
            let bare = row.is_role && flavor == Flavor::Mariadb;
            let any_role = flavor == Flavor::Mysql && (superuser || grants_roles > 0);
            DatabaseUser {
                name: row.name,
                host: (!bare).then_some(row.host),
                role,
                current: is_current,
                system: row.is_system,
                superuser: row.superuser,
                can_log_in: !bare && !row.locked,
                create_databases: row.creates_databases,
                create_users: row.creates_users,
                expires: None,
                connection_limit: i32::try_from(row.connection_limit)
                    .ok()
                    .filter(|limit| *limit > 0),
                properties: Vec::new(),
                member_of: member_of.remove(&id).unwrap_or_default(),
                can_edit: writable && (manages || is_current) && !row.is_system && !bare,
                can_drop: manages && !row.is_system && !is_current,
                can_grant: writable && !is_current && (any_role || administers.contains(&id)),
                id,
            }
        })
        .collect();
    Ok(Accounts {
        list: UserList {
            users,
            can_create: manages,
            support: UserSupport {
                hosts: true,
                expiry: false,
                superuser: false,
                release: false,
            },
        },
        default_roles,
        current,
    })
}

pub(super) async fn users(pool: &MySqlPool, flavor: Flavor) -> Result<UserList, DriverError> {
    Ok(accounts(pool, flavor).await?.list)
}

async fn grants(pool: &MySqlPool, schema: &str) -> Result<Vec<GrantRow>, DriverError> {
    Ok(sqlx::query_as(GRANTS)
        .bind(schema)
        .bind(schema)
        .fetch_all(pool)
        .await?)
}

/// The privileges the user of the connection may hand out on a place: the ones it has there,
/// while it holds the grant option there or on a wider place.
fn changeable(
    access: &Access,
    grant_options: &HashSet<(String, String)>,
    current: &str,
    place: &str,
    above: &[(String, String)],
    privileges: &[Privilege],
) -> HashSet<String> {
    let roles = access.roles_of(current);
    let may_grant = [place]
        .into_iter()
        .chain(above.iter().map(|(wider, _)| wider.as_str()))
        .any(|place| {
            roles
                .iter()
                .any(|role| grant_options.contains(&((*role).to_owned(), place.to_owned())))
        });
    if !may_grant {
        return HashSet::new();
    }
    privileges
        .iter()
        .filter(|privilege| access.allows(current, place, above, privilege.name))
        .map(|privilege| privilege.name.to_owned())
        .collect()
}

struct Loaded {
    accounts: Accounts,
    access: Access,
    places: Vec<Place>,
}

/// The server, a schema and its tables, with everything that decides who may do what there.
async fn load(pool: &MySqlPool, flavor: Flavor, schema: &str) -> Result<Loaded, DriverError> {
    let accounts = accounts(pool, flavor).await?;
    let schema_id = quote(schema);
    let mut held = Vec::new();
    let mut grant_options = HashSet::new();
    for row in grants(pool, schema).await? {
        let (place, fixed) = match (row.pattern, row.table_name) {
            (None, _) => (SERVER.to_owned(), None),
            (Some(_), Some(table)) => (table_id(schema, &table), None),
            (Some(pattern), None) if is_exactly(&pattern, schema) => (schema_id.clone(), None),
            (Some(pattern), None) => (schema_id.clone(), Some(format!("{pattern}.*"))),
        };
        if row.grantable {
            grant_options.insert((row.grantee.clone(), place.clone()));
        }
        held.push(Grant {
            grantee: row.grantee,
            place,
            privilege: row.privilege,
            grantable: row.grantable,
            fixed,
        });
    }
    let access = Access::new(accounts.members(), held, PUBLIC, accounts.current.clone());

    let above_schema = vec![(SERVER.to_owned(), "every database".to_owned())];
    let mut above_table = vec![(schema_id.clone(), format!("{schema}.*"))];
    above_table.extend(above_schema.iter().cloned());
    let everything: Vec<Privilege> = TABLE.iter().chain(ROUTINES).copied().collect();
    let place = |id: String,
                 target: GrantTarget,
                 name: String,
                 detail: Option<String>,
                 privileges: Vec<Privilege>,
                 above: Vec<(String, String)>| Place {
        changeable: changeable(
            &access,
            &grant_options,
            &accounts.current,
            &id,
            &above,
            &privileges,
        ),
        id,
        target,
        name,
        detail,
        privileges,
        above,
    };
    let mut places = vec![
        place(
            SERVER.to_owned(),
            GrantTarget::Server,
            "Every Database".to_owned(),
            Some(SERVER.to_owned()),
            everything.clone(),
            Vec::new(),
        ),
        place(
            schema_id.clone(),
            GrantTarget::Schema { schema: schema_id },
            "All Tables".to_owned(),
            Some(format!("{schema}.*")),
            everything,
            above_schema,
        ),
    ];
    let tables: Vec<TableRow> = sqlx::query_as(TABLES).bind(schema).fetch_all(pool).await?;
    for table in tables {
        let id = table_id(schema, &table.name);
        places.push(place(
            id.clone(),
            GrantTarget::Table { table: id },
            table.name,
            table.is_view.then(|| "View".to_owned()),
            TABLE.to_vec(),
            above_table.clone(),
        ));
    }
    Ok(Loaded {
        accounts,
        access,
        places,
    })
}

pub(super) async fn table(
    pool: &MySqlPool,
    flavor: Flavor,
    id: &str,
) -> Result<AccessGrid, DriverError> {
    let unknown = || DriverError::UnknownTable(id.to_owned());
    let (schema, name) = split_table_id(id).ok_or_else(unknown)?;
    let Loaded {
        accounts,
        access,
        places,
    } = load(pool, flavor, &schema).await?;
    let id = table_id(&schema, &name);
    let place = places
        .iter()
        .find(|place| place.id == id)
        .ok_or_else(unknown)?;
    Ok(AccessGrid {
        privileges: TABLE.to_vec(),
        rows: accounts
            .list
            .users
            .iter()
            .filter(|user| !user.system)
            .map(|user| {
                let mut row = access.row(&user.id, place, false);
                row.name.clone_from(&user.name);
                row.detail = if user.role {
                    Some("Role".to_owned())
                } else {
                    user.host.clone()
                };
                row
            })
            .collect(),
        gate: None,
    })
}

pub(super) async fn user_grid(
    pool: &MySqlPool,
    flavor: Flavor,
    user: &str,
    schema: &str,
) -> Result<AccessGrid, DriverError> {
    let unknown = || DriverError::UnknownSchema(schema.to_owned());
    let name = unquote(schema, DDL.quote).ok_or_else(unknown)?;
    if !schema_exists(pool, &name).await? {
        return Err(unknown());
    }
    let Loaded {
        accounts,
        access,
        places,
    } = load(pool, flavor, &name).await?;
    accounts.find(user)?;
    Ok(AccessGrid {
        privileges: TABLE.iter().chain(ROUTINES).copied().collect(),
        rows: places
            .iter()
            .map(|place| access.row(user, place, false))
            .collect(),
        gate: None,
    })
}

async fn schema_exists(pool: &MySqlPool, name: &str) -> Result<bool, DriverError> {
    let found: i64 = sqlx::query_scalar(SCHEMA_EXISTS)
        .bind(name)
        .fetch_one(pool)
        .await?;
    Ok(found > 0)
}

fn create_user(user: &UserInput, flavor: Flavor) -> Result<String, DriverError> {
    DDL.name(&user.name)?;
    let host = user.host.as_deref().unwrap_or("%");
    if user.role {
        let host = (flavor == Flavor::Mysql).then_some(host);
        return Ok(format!("CREATE ROLE {};", account(&user.name, host)));
    }
    let ident = account(&user.name, Some(host));
    let mut options = vec![format!("CREATE USER {ident}")];
    if let Some(password) = &user.password {
        options.push(format!("IDENTIFIED BY {}", DDL.literal(password.as_str())));
    }
    if let Some(limit) = user.connection_limit {
        options.push(format!("WITH MAX_USER_CONNECTIONS {limit}"));
    }
    if !user.can_log_in {
        options.push("ACCOUNT LOCK".to_owned());
    }
    let mut statements = vec![format!("{};", options.join("\n  "))];
    for (on, privilege) in [
        (user.create_databases, "CREATE"),
        (user.create_users, "CREATE USER"),
    ] {
        if on {
            statements.push(format!("GRANT {privilege} ON *.* TO {ident};"));
        }
    }
    Ok(statements.join("\n"))
}

fn edit_user(current: &DatabaseUser, to: &UserInput) -> Result<String, DriverError> {
    DDL.name(&to.name)?;
    let mut statements = Vec::new();
    let mut ident = ident(current);
    let host = to.host.as_deref().or(current.host.as_deref());
    if to.name != current.name || host != current.host.as_deref() {
        let renamed = account(&to.name, host);
        statements.push(format!("RENAME USER {ident} TO {renamed};"));
        ident = renamed;
    }
    let mut options = Vec::new();
    if let Some(password) = &to.password {
        options.push(format!("IDENTIFIED BY {}", DDL.literal(password.as_str())));
    }
    if to.connection_limit != current.connection_limit {
        options.push(format!(
            "WITH MAX_USER_CONNECTIONS {}",
            to.connection_limit.unwrap_or(0)
        ));
    }
    if to.can_log_in != current.can_log_in {
        let lock = if to.can_log_in { "UNLOCK" } else { "LOCK" };
        options.push(format!("ACCOUNT {lock}"));
    }
    if !options.is_empty() {
        options.insert(0, format!("ALTER USER {ident}"));
        statements.push(format!("{};", options.join("\n  ")));
    }
    for (before, after, privilege) in [
        (current.create_databases, to.create_databases, "CREATE"),
        (current.create_users, to.create_users, "CREATE USER"),
    ] {
        if before != after {
            statements.push(if after {
                format!("GRANT {privilege} ON *.* TO {ident};")
            } else {
                format!("REVOKE {privilege} ON *.* FROM {ident};")
            });
        }
    }
    if statements.is_empty() {
        return Err(NOTHING_CHANGED);
    }
    Ok(statements.join("\n"))
}

fn grant_sql(grant: bool, privileges: &str, on: &str, user: &str) -> String {
    if grant {
        format!("GRANT {privileges} ON {on} TO {user};")
    } else {
        format!("REVOKE {privileges} ON {on} FROM {user};")
    }
}

/// The names a grant on a schema is written with. The ones that are there are used as they are:
/// taking a permission away under another spelling fails.
fn schema_patterns(
    rows: &[GrantRow],
    change: &GrantChange,
    schema: &str,
    wildcards: bool,
) -> Vec<String> {
    let there: BTreeSet<&String> = rows
        .iter()
        .filter(|row| row.grantee == change.user && row.table_name.is_none())
        .filter(|row| change.grant || change.privileges.contains(&row.privilege))
        .filter_map(|row| row.pattern.as_ref())
        .filter(|pattern| is_exactly(pattern, schema))
        .collect();
    let mut patterns: Vec<String> = there.into_iter().cloned().collect();
    if patterns.is_empty() {
        patterns.push(if wildcards {
            escaped(schema)
        } else {
            schema.to_owned()
        });
    }
    if change.grant {
        patterns.truncate(1);
    }
    patterns
}

async fn set_grants(
    pool: &MySqlPool,
    flavor: Flavor,
    changes: &[GrantChange],
) -> Result<String, DriverError> {
    let accounts = accounts(pool, flavor).await?;
    // With partial revokes on, MySQL reads the name of a schema as it is.
    let partial_revokes: Option<(String, String)> =
        sqlx::query_as("SHOW VARIABLES LIKE 'partial_revokes'")
            .fetch_optional(pool)
            .await?;
    let wildcards = partial_revokes.is_none_or(|(_, value)| value != "ON");
    let mut tables: HashMap<String, HashSet<String>> = HashMap::new();
    let everything: Vec<Privilege> = TABLE.iter().chain(ROUTINES).copied().collect();
    let mut statements = Vec::new();
    for (change, targets) in by_user_and_privileges(changes) {
        let user = ident(accounts.find(&change.user)?);
        for target in targets {
            match target {
                GrantTarget::Server => {
                    let privileges = known_privileges(&change.privileges, &everything)?;
                    statements.push(grant_sql(change.grant, &privileges, SERVER, &user));
                }
                GrantTarget::Schema { schema } => {
                    let unknown = || DriverError::UnknownSchema(schema.clone());
                    let name = unquote(schema, DDL.quote).ok_or_else(unknown)?;
                    if !schema_exists(pool, &name).await? {
                        return Err(unknown());
                    }
                    let privileges = known_privileges(&change.privileges, &everything)?;
                    let rows = grants(pool, &name).await?;
                    for pattern in schema_patterns(&rows, change, &name, wildcards) {
                        let on = format!("{}.*", quote(&pattern));
                        statements.push(grant_sql(change.grant, &privileges, &on, &user));
                    }
                }
                GrantTarget::Table { table } => {
                    let unknown = || DriverError::UnknownTable(table.clone());
                    let (schema, name) = split_table_id(table).ok_or_else(unknown)?;
                    if !tables.contains_key(&schema) {
                        let rows: Vec<TableRow> =
                            sqlx::query_as(TABLES).bind(&schema).fetch_all(pool).await?;
                        let names = rows.into_iter().map(|row| row.name).collect();
                        tables.insert(schema.clone(), names);
                    }
                    if !tables
                        .get(&schema)
                        .is_some_and(|names| names.contains(&name))
                    {
                        return Err(unknown());
                    }
                    let privileges = known_privileges(&change.privileges, TABLE)?;
                    let on = table_id(&schema, &name);
                    statements.push(grant_sql(change.grant, &privileges, &on, &user));
                }
                GrantTarget::Database | GrantTarget::FutureTables { .. } => {
                    return Err(NO_SUCH_TARGET);
                }
            }
        }
    }
    if statements.is_empty() {
        return Err(NOTHING_CHANGED);
    }
    Ok(statements.join("\n"))
}

/// A role counts only while it is active, and at login only the default ones are.
fn set_roles(
    accounts: &Accounts,
    flavor: Flavor,
    user: &str,
    grant: &[String],
    revoke: &[String],
) -> Result<String, DriverError> {
    let member = accounts.find(user)?;
    let to = ident(member);
    let idents = |ids: &[String]| -> Result<Vec<String>, DriverError> {
        ids.iter().map(|id| Ok(ident(accounts.find(id)?))).collect()
    };
    let (granted, revoked) = (idents(grant)?, idents(revoke)?);
    let mut statements = Vec::new();
    match flavor {
        Flavor::Mysql => {
            if !revoked.is_empty() {
                statements.push(format!("REVOKE {} FROM {to};", revoked.join(", ")));
            }
            if !granted.is_empty() {
                statements.push(format!("GRANT {} TO {to};", granted.join(", ")));
                if !member.role {
                    statements.push(format!("SET DEFAULT ROLE ALL TO {to};"));
                }
            }
        }
        Flavor::Mariadb => {
            let default = accounts.default_roles.get(user);
            let loses_default = default.is_some_and(|role| revoke.contains(role));
            if loses_default {
                statements.push(format!("SET DEFAULT ROLE NONE FOR {to};"));
            }
            for role in &revoked {
                statements.push(format!("REVOKE {role} FROM {to};"));
            }
            for role in &granted {
                statements.push(format!("GRANT {role} TO {to};"));
            }
            if let Some(role) = granted.first()
                && !member.role
                && (default.is_none() || loses_default)
            {
                statements.push(format!("SET DEFAULT ROLE {role} FOR {to};"));
            }
        }
    }
    if statements.is_empty() {
        return Err(NOTHING_CHANGED);
    }
    Ok(statements.join("\n"))
}

pub(super) async fn change_sql(
    pool: &MySqlPool,
    flavor: Flavor,
    change: &AccessChange,
) -> Result<String, DriverError> {
    match change {
        AccessChange::CreateUser { user } => create_user(user, flavor),
        AccessChange::EditUser { user, to } => {
            edit_user(accounts(pool, flavor).await?.find(user)?, to)
        }
        AccessChange::DropUser { user, .. } => {
            let accounts = accounts(pool, flavor).await?;
            let user = accounts.find(user)?;
            // Only MariaDB keeps roles apart; there they have no host.
            let noun = if user.host.is_none() { "ROLE" } else { "USER" };
            Ok(format!("DROP {noun} {};", ident(user)))
        }
        AccessChange::SetGrants { changes, .. } => set_grants(pool, flavor, changes).await,
        AccessChange::SetRoles {
            user,
            grant,
            revoke,
        } => set_roles(&accounts(pool, flavor).await?, flavor, user, grant, revoke),
    }
}

#[cfg(test)]
mod tests {
    use dbrew_core::NewPassword;

    use super::*;

    fn input() -> UserInput {
        UserInput {
            name: "o'dd".to_owned(),
            host: None,
            role: false,
            password: Some(NewPassword::new("a\\b")),
            can_log_in: false,
            expires: None,
            connection_limit: Some(5),
            create_databases: true,
            create_users: false,
            superuser: false,
        }
    }

    #[test]
    fn creates_a_user_with_its_host_and_wider_rights_as_grants() {
        let sql = create_user(&input(), Flavor::Mysql).unwrap();

        assert_eq!(
            sql,
            "CREATE USER 'o''dd'@'%'\n  IDENTIFIED BY 'a\\\\b'\n  WITH MAX_USER_CONNECTIONS 5\n  \
             ACCOUNT LOCK;\nGRANT CREATE ON *.* TO 'o''dd'@'%';"
        );
    }

    #[test]
    fn creates_a_role_with_a_host_only_in_mysql() {
        let role = UserInput {
            role: true,
            ..input()
        };

        assert_eq!(
            create_user(&role, Flavor::Mysql).unwrap(),
            "CREATE ROLE 'o''dd'@'%';"
        );
        assert_eq!(
            create_user(&role, Flavor::Mariadb).unwrap(),
            "CREATE ROLE 'o''dd';"
        );
    }

    #[test]
    fn revokes_a_schema_grant_the_way_it_was_written() {
        let row = |pattern: &str| GrantRow {
            grantee: "'app'@'%'".to_owned(),
            pattern: Some(pattern.to_owned()),
            table_name: None,
            privilege: "SELECT".to_owned(),
            grantable: false,
        };
        let change = |grant: bool| GrantChange {
            user: "'app'@'%'".to_owned(),
            target: GrantTarget::Schema {
                schema: "`my_shop`".to_owned(),
            },
            privileges: vec!["SELECT".to_owned()],
            grant,
        };
        let both = [row("my_shop"), row("my\\_shop"), row("my%")];
        let patterns =
            |rows: &[GrantRow], grant| schema_patterns(rows, &change(grant), "my_shop", true);

        assert_eq!(patterns(&both, false), ["my\\_shop", "my_shop"]);
        assert_eq!(patterns(&both[..1], true), ["my_shop"]);
        assert_eq!(patterns(&[], true), ["my\\_shop"]);
    }
}
