use std::collections::{HashMap, HashSet};

use dbrew_core::{
    AccessChange, AccessGrid, DatabaseUser, GrantChange, GrantTarget, NewPassword, Privilege,
    Property, UserInput, UserList, UserSupport,
};
use sqlx::PgPool;

use super::structure::DDL;
use crate::DriverError;
use crate::sql::access::{
    Access, Grant, Member, NO_SUCH_TARGET, NOTHING_CHANGED, Place, by_user_and_privileges,
    known_privileges,
};

/// The id of everybody. A role cannot have it: `quote_ident` puts quotes around capitals.
const PUBLIC: &str = "PUBLIC";

const fn privilege(name: &'static str, hint: &'static str) -> Privilege {
    Privilege { name, hint }
}

const DATABASE: &[Privilege] = &[
    privilege("CONNECT", "Connect to the database"),
    privilege("CREATE", "Create schemas in a database, tables in a schema"),
    privilege("TEMPORARY", "Create temporary tables"),
];

const SCHEMA: &[Privilege] = &[
    privilege("USAGE", "Reach what is in the schema"),
    privilege("CREATE", "Create schemas in a database, tables in a schema"),
];

const TABLE: &[Privilege] = &[
    privilege("SELECT", "Read rows"),
    privilege("INSERT", "Add rows"),
    privilege("UPDATE", "Change rows"),
    privilege("DELETE", "Delete rows"),
    privilege("TRUNCATE", "Delete all rows at once"),
    privilege("REFERENCES", "Create foreign keys that point here"),
    privilege("TRIGGER", "Create triggers"),
    MAINTAIN,
];

/// Since PostgreSQL 17.
const MAINTAIN: Privilege = privilege("MAINTAIN", "Vacuum, analyze and reindex");

/// Roles the server gives permissions that are in no access list.
const BUILT_IN: &[(&str, &[&str])] = &[
    ("pg_read_all_data", &["SELECT", "USAGE"]),
    (
        "pg_write_all_data",
        &["INSERT", "UPDATE", "DELETE", "USAGE"],
    ),
    ("pg_maintain", &["MAINTAIN"]),
];

const SERVER: &str = "SELECT current_setting('server_version_num')::int AS version, \
            pg_is_in_recovery() OR current_setting('default_transaction_read_only')::bool \
              AS read_only, \
            r.rolsuper AS superuser, r.rolcreaterole AS creates_roles, r.rolname::text AS name, \
            quote_ident(r.rolname) AS id \
     FROM pg_roles r WHERE r.rolname = current_user";

// Since PostgreSQL 16 a role that may create roles manages only the ones it has the admin option
// on. A superuser has it on all of them.
const ROLES: &str = "SELECT quote_ident(r.rolname) AS id, r.rolname::text AS name, \
            r.rolcanlogin AS can_log_in, r.rolsuper AS superuser, r.rolcreatedb AS creates_databases, \
            r.rolcreaterole AS creates_roles, r.rolreplication AS replication, \
            r.rolbypassrls AS bypasses_row_security, r.rolconnlimit AS connection_limit, \
            CASE WHEN isfinite(r.rolvaliduntil) THEN r.rolvaliduntil::text END AS expires, \
            r.rolname ~ '^pg_' AS system, \
            shobj_description(r.oid, 'pg_authid') AS comment, \
            c.rolsuper OR (NOT r.rolsuper AND CASE \
              WHEN current_setting('server_version_num')::int >= 160000 \
              THEN pg_has_role(r.oid, 'MEMBER WITH ADMIN OPTION') \
              ELSE c.rolcreaterole END) AS managed, \
            EXISTS (SELECT 1 FROM pg_database d WHERE d.datname = current_database() \
                    AND d.datdba = r.oid) AS owns_database \
     FROM pg_roles r CROSS JOIN (SELECT * FROM pg_roles WHERE rolname = current_user) c \
     ORDER BY r.rolname";

// Whoever creates a role gets the admin option on it, without being in it: that is left out. A
// revoke takes away only what its own grantor granted, so any other one is named.
const MEMBERSHIPS: &str = "SELECT quote_ident(m.rolname) AS member, quote_ident(g.rolname) AS role, \
            coalesce((to_jsonb(a) ->> 'inherit_option')::bool, m.rolinherit) AS inherits, \
            CASE WHEN current_setting('server_version_num')::int >= 160000 \
                  AND a.grantor <> CASE WHEN c.rolsuper THEN 10::oid ELSE c.oid END \
                 THEN quote_ident(b.rolname) END AS other_grantor \
     FROM pg_auth_members a \
     JOIN pg_roles m ON m.oid = a.member \
     JOIN pg_roles g ON g.oid = a.roleid \
     LEFT JOIN pg_roles b ON b.oid = a.grantor \
     CROSS JOIN (SELECT * FROM pg_roles WHERE rolname = current_user) c \
     WHERE coalesce((to_jsonb(a) ->> 'inherit_option')::bool, true) \
        OR coalesce((to_jsonb(a) ->> 'set_option')::bool, true) \
     ORDER BY g.rolname";

/// The database, a schema and its tables ($1), or one table ($2), with their access lists.
macro_rules! places {
    ($select:literal) => {
        concat!(
            "WITH place AS ( \
               SELECT 'database' AS kind, d.oid, quote_ident(d.datname) AS id, \
                      d.datname::text AS name, d.datdba AS owner, \
                      coalesce(d.datacl, acldefault('d', d.datdba)) AS acl \
               FROM pg_database d WHERE $2::text IS NULL AND d.datname = current_database() \
               UNION ALL \
               SELECT 'schema', n.oid, quote_ident(n.nspname), n.nspname::text, n.nspowner, \
                      coalesce(n.nspacl, acldefault('n', n.nspowner)) \
               FROM pg_namespace n WHERE $2::text IS NULL AND quote_ident(n.nspname) = $1::text \
               UNION ALL \
               SELECT CASE WHEN c.relkind IN ('v', 'm') THEN 'view' ELSE 'table' END, c.oid, \
                      quote_ident(n.nspname) || '.' || quote_ident(c.relname), c.relname::text, \
                      c.relowner, coalesce(c.relacl, acldefault('r', c.relowner)) \
               FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace \
               WHERE c.relkind IN ('r', 'p', 'f', 'v', 'm') \
                 AND CASE WHEN $2::text IS NULL THEN quote_ident(n.nspname) = $1::text \
                          ELSE c.oid = to_regclass($2::text) END) ",
            $select
        )
    };
}

const PLACES: &str = places!(
    "SELECT p.kind, p.id, p.name, \
            ARRAY(SELECT v.name FROM unnest(CASE p.kind WHEN 'database' THEN $3::text[] \
                                            WHEN 'schema' THEN $4::text[] ELSE $5::text[] END) \
                    AS v(name) \
                  WHERE CASE p.kind \
                    WHEN 'database' THEN has_database_privilege(p.oid, v.name || ' WITH GRANT OPTION') \
                    WHEN 'schema' THEN has_schema_privilege(p.oid, v.name || ' WITH GRANT OPTION') \
                    ELSE has_table_privilege(p.oid, v.name || ' WITH GRANT OPTION') END) \
              AS changeable \
     FROM place p ORDER BY p.kind NOT IN ('database'), p.kind NOT IN ('schema'), p.name"
);

// A revoke takes away what its grantor granted: the owner, for the owner and for a superuser, or
// the user itself. It says nothing about a grant of someone else that stays.
const GRANTS: &str = places!(
    "SELECT p.kind, p.id, coalesce(quote_ident(r.rolname), 'PUBLIC') AS grantee, \
            a.privilege_type::text AS privilege, a.is_grantable AS grantable, \
            CASE WHEN a.grantee = p.owner THEN 'owner' \
                 WHEN a.grantor <> CASE WHEN pg_has_role(p.owner, 'USAGE') THEN p.owner \
                                        ELSE c.oid END \
                 THEN 'a grant by ' || pg_get_userbyid(a.grantor)::text END AS fixed \
     FROM place p CROSS JOIN LATERAL aclexplode(p.acl) a \
     LEFT JOIN pg_roles r ON r.oid = a.grantee \
     CROSS JOIN (SELECT oid FROM pg_roles WHERE rolname = current_user) c"
);

const FUTURE_GRANTS: &str = "SELECT 'future' AS kind, $1::text AS id, \
            coalesce(quote_ident(r.rolname), 'PUBLIC') AS grantee, \
            a.privilege_type::text AS privilege, a.is_grantable AS grantable, \
            CASE WHEN d.defaclnamespace = 0 THEN 'every schema' END AS fixed \
     FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) a \
     LEFT JOIN pg_roles r ON r.oid = a.grantee \
     LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace \
     WHERE d.defaclobjtype = 'r' AND a.grantee <> d.defaclrole \
       AND pg_get_userbyid(d.defaclrole) = current_user \
       AND (d.defaclnamespace = 0 OR quote_ident(n.nspname) = $1::text)";

const LET_IN: &str = "SELECT quote_ident(r.rolname) FROM pg_roles r CROSS JOIN pg_namespace n \
     WHERE quote_ident(n.nspname) = $1 AND has_schema_privilege(r.oid, n.oid, 'USAGE') \
     UNION ALL \
     SELECT 'PUBLIC' FROM pg_namespace n \
     WHERE quote_ident(n.nspname) = $1 AND has_schema_privilege(0::oid, n.oid, 'USAGE')";

const TABLE_SCHEMAS: &str = "SELECT quote_ident(n.nspname) || '.' || quote_ident(c.relname) AS id, \
            quote_ident(n.nspname) AS schema \
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace \
     WHERE c.relkind IN ('r', 'p', 'f', 'v', 'm') \
       AND quote_ident(n.nspname) || '.' || quote_ident(c.relname) = ANY ($1::text[])";

const SCHEMAS: &str = "SELECT quote_ident(nspname) FROM pg_namespace";

#[derive(sqlx::FromRow)]
struct Server {
    version: i32,
    read_only: bool,
    superuser: bool,
    creates_roles: bool,
    name: String,
    id: String,
}

#[derive(Clone, sqlx::FromRow)]
struct RoleRow {
    id: String,
    name: String,
    can_log_in: bool,
    superuser: bool,
    creates_databases: bool,
    creates_roles: bool,
    replication: bool,
    bypasses_row_security: bool,
    connection_limit: i32,
    expires: Option<String>,
    system: bool,
    comment: Option<String>,
    managed: bool,
    owns_database: bool,
}

#[derive(sqlx::FromRow)]
struct MembershipRow {
    member: String,
    role: String,
    inherits: bool,
    other_grantor: Option<String>,
}

#[derive(sqlx::FromRow)]
struct PlaceRow {
    kind: String,
    id: String,
    name: String,
    changeable: Vec<String>,
}

#[derive(sqlx::FromRow)]
struct GrantRow {
    kind: String,
    id: String,
    grantee: String,
    privilege: String,
    grantable: bool,
    fixed: Option<String>,
}

impl Server {
    async fn load(pool: &PgPool) -> Result<Self, DriverError> {
        Ok(sqlx::query_as(SERVER).fetch_one(pool).await?)
    }

    fn table_privileges(&self) -> Vec<Privilege> {
        TABLE
            .iter()
            .copied()
            .filter(|privilege| self.version >= 170_000 || *privilege != MAINTAIN)
            .collect()
    }
}

async fn roles(pool: &PgPool) -> Result<Vec<RoleRow>, DriverError> {
    Ok(sqlx::query_as(ROLES).fetch_all(pool).await?)
}

async fn memberships(pool: &PgPool) -> Result<Vec<MembershipRow>, DriverError> {
    Ok(sqlx::query_as(MEMBERSHIPS).fetch_all(pool).await?)
}

fn user(row: RoleRow, server: &Server, member_of: Vec<String>) -> DatabaseUser {
    let writable = !server.read_only;
    let current = row.id == server.id;
    let mut properties = Vec::new();
    if row.replication {
        properties.push(Property::new("Replication", "Allowed"));
    }
    if row.bypasses_row_security {
        properties.push(Property::new("Row Security", "Bypassed"));
    }
    if let Some(comment) = row.comment {
        properties.push(Property::new("Comment", comment));
    }
    let managed = writable && row.managed && !row.system;
    DatabaseUser {
        id: row.id,
        name: row.name,
        host: None,
        role: !row.can_log_in,
        current,
        system: row.system,
        superuser: row.superuser,
        can_log_in: row.can_log_in,
        create_databases: row.creates_databases,
        create_users: row.creates_roles,
        expires: row.expires,
        connection_limit: Some(row.connection_limit).filter(|limit| *limit >= 0),
        properties,
        member_of,
        // Everybody may change their own password.
        can_edit: managed || (writable && current),
        can_drop: managed && !current,
        can_grant: writable && row.managed && !current,
    }
}

pub(super) async fn users(pool: &PgPool) -> Result<UserList, DriverError> {
    let server = Server::load(pool).await?;
    let mut member_of: HashMap<String, Vec<String>> = HashMap::new();
    for row in memberships(pool).await? {
        let roles = member_of.entry(row.member).or_default();
        if !roles.contains(&row.role) {
            roles.push(row.role);
        }
    }
    let users = roles(pool)
        .await?
        .into_iter()
        .map(|row| {
            let member_of = member_of.remove(&row.id).unwrap_or_default();
            user(row, &server, member_of)
        })
        .collect();
    Ok(UserList {
        users,
        can_create: !server.read_only && (server.superuser || server.creates_roles),
        support: UserSupport {
            hosts: false,
            expiry: true,
            superuser: server.superuser,
            release: true,
        },
    })
}

fn place_id(kind: &str, id: &str) -> String {
    format!("{kind}:{id}")
}

/// The places of a schema, or one table, with everything that decides who may do what there.
struct Loaded {
    server: Server,
    roles: Vec<RoleRow>,
    places: Vec<Place>,
    access: Access,
    let_in: HashSet<String>,
}

async fn load(pool: &PgPool, schema: &str, table: Option<&str>) -> Result<Loaded, DriverError> {
    let server = Server::load(pool).await?;
    let table_privileges = server.table_privileges();
    let names = |known: &[Privilege]| -> Vec<&'static str> {
        known.iter().map(|privilege| privilege.name).collect()
    };
    let rows: Vec<PlaceRow> = sqlx::query_as(PLACES)
        .bind(schema)
        .bind(table)
        .bind(names(DATABASE))
        .bind(names(SCHEMA))
        .bind(names(&table_privileges))
        .fetch_all(pool)
        .await?;
    let mut places = Vec::with_capacity(rows.len() + 1);
    for row in rows {
        let (target, detail, privileges) = match row.kind.as_str() {
            "database" => (GrantTarget::Database, "Database", DATABASE.to_vec()),
            "schema" => (
                GrantTarget::Schema {
                    schema: row.id.clone(),
                },
                "Schema",
                SCHEMA.to_vec(),
            ),
            kind => (
                GrantTarget::Table {
                    table: row.id.clone(),
                },
                if kind == "view" { "View" } else { "" },
                table_privileges.clone(),
            ),
        };
        let is_schema = row.kind == "schema";
        places.push(Place {
            id: place_id(&row.kind, &row.id),
            target,
            name: row.name,
            detail: Some(detail.to_owned()).filter(|detail| !detail.is_empty()),
            privileges,
            above: Vec::new(),
            changeable: if server.read_only {
                HashSet::new()
            } else {
                row.changeable.into_iter().collect()
            },
        });
        if is_schema {
            places.push(Place {
                id: place_id("future", schema),
                target: GrantTarget::FutureTables {
                    schema: schema.to_owned(),
                },
                name: "Future Tables".to_owned(),
                detail: Some(format!("Created by {}", server.name)),
                privileges: table_privileges.clone(),
                above: Vec::new(),
                changeable: if server.read_only {
                    HashSet::new()
                } else {
                    names(&table_privileges)
                        .into_iter()
                        .map(str::to_owned)
                        .collect()
                },
            });
        }
    }

    let mut rows: Vec<GrantRow> = sqlx::query_as(GRANTS)
        .bind(schema)
        .bind(table)
        .fetch_all(pool)
        .await?;
    if table.is_none() {
        let future: Vec<GrantRow> = sqlx::query_as(FUTURE_GRANTS)
            .bind(schema)
            .fetch_all(pool)
            .await?;
        rows.extend(future);
    }
    let mut grants: Vec<Grant> = rows
        .into_iter()
        .map(|row| Grant {
            grantee: row.grantee,
            place: place_id(&row.kind, &row.id),
            privilege: row.privilege,
            grantable: row.grantable,
            fixed: row.fixed,
        })
        .collect();
    let given = |grantee: &str, place: &Place, privilege: &str, reason: &str| Grant {
        grantee: grantee.to_owned(),
        place: place.id.clone(),
        privilege: privilege.to_owned(),
        grantable: false,
        fixed: Some(reason.to_owned()),
    };
    for place in &places {
        for (role, privileges) in BUILT_IN {
            for privilege in &place.privileges {
                if privileges.contains(&privilege.name) {
                    grants.push(given(role, place, privilege.name, "built in"));
                }
            }
        }
        if matches!(place.target, GrantTarget::FutureTables { .. }) {
            for privilege in &place.privileges {
                grants.push(given(&server.id, place, privilege.name, "owner"));
            }
        }
    }

    let roles = roles(pool).await?;
    let mut inherits: HashMap<String, Vec<String>> = HashMap::new();
    for row in memberships(pool).await? {
        if row.inherits {
            inherits.entry(row.member).or_default().push(row.role);
        }
    }
    let members: Vec<Member> = roles
        .iter()
        .map(|role| {
            let mut inherits = inherits.remove(&role.id).unwrap_or_default();
            if role.owns_database {
                inherits.push("pg_database_owner".to_owned());
            }
            Member {
                id: role.id.clone(),
                name: role.name.clone(),
                superuser: role.superuser,
                inherits,
            }
        })
        .collect();
    let let_in: Vec<String> = sqlx::query_scalar(LET_IN)
        .bind(schema)
        .fetch_all(pool)
        .await?;
    let access = Access::new(members, grants, PUBLIC, server.id.clone());
    Ok(Loaded {
        server,
        roles,
        places,
        access,
        let_in: let_in.into_iter().collect(),
    })
}

pub(super) async fn table(pool: &PgPool, id: &str) -> Result<AccessGrid, DriverError> {
    let unknown = || DriverError::UnknownTable(id.to_owned());
    let found: Option<(String, String)> = sqlx::query_as(TABLE_SCHEMAS)
        .bind([id])
        .fetch_optional(pool)
        .await?;
    let (_, schema) = found.ok_or_else(unknown)?;
    let loaded = load(pool, &schema, Some(id)).await?;
    let place = loaded.places.first().ok_or_else(unknown)?;
    let row = |id: &str, name: &str, detail: Option<&str>| {
        let mut row = loaded.access.row(id, place, !loaded.let_in.contains(id));
        name.clone_into(&mut row.name);
        row.detail = detail.map(str::to_owned);
        row
    };
    let mut rows = vec![row(PUBLIC, PUBLIC, Some("Everybody"))];
    for role in &loaded.roles {
        let detail = (!role.can_log_in).then_some("Role");
        let found = row(&role.id, &role.name, detail);
        // The roles of the server are many, and matter only where one was given something.
        if !role.system || found.cells.iter().any(|cell| cell.granted) {
            rows.push(found);
        }
    }
    Ok(AccessGrid {
        privileges: loaded.server.table_privileges(),
        rows,
        gate: Some(schema),
    })
}

pub(super) async fn user_grid(
    pool: &PgPool,
    user: &str,
    schema: &str,
) -> Result<AccessGrid, DriverError> {
    let loaded = load(pool, schema, None).await?;
    if user != PUBLIC && !loaded.roles.iter().any(|role| role.id == user) {
        return Err(DriverError::UnknownUser(user.to_owned()));
    }
    if !loaded
        .places
        .iter()
        .any(|place| matches!(place.target, GrantTarget::Schema { .. }))
    {
        return Err(DriverError::UnknownSchema(schema.to_owned()));
    }
    let shut_out = !loaded.let_in.contains(user);
    let mut privileges = loaded.server.table_privileges();
    for privilege in SCHEMA.iter().chain(DATABASE) {
        if !privileges.contains(privilege) {
            privileges.push(*privilege);
        }
    }
    Ok(AccessGrid {
        privileges,
        rows: loaded
            .places
            .iter()
            .map(|place| {
                let behind = matches!(
                    place.target,
                    GrantTarget::Table { .. } | GrantTarget::FutureTables { .. }
                );
                loaded.access.row(user, place, behind && shut_out)
            })
            .collect(),
        gate: Some(schema.to_owned()),
    })
}

fn password(password: &NewPassword) -> String {
    format!("PASSWORD {}", DDL.literal(password.as_str()))
}

fn valid_until(expires: Option<&str>) -> String {
    format!("VALID UNTIL {}", DDL.literal(expires.unwrap_or("infinity")))
}

fn connection_limit(limit: Option<i32>) -> String {
    format!("CONNECTION LIMIT {}", limit.unwrap_or(-1))
}

const fn flag(on: bool, name: &'static str, without: &'static str) -> &'static str {
    if on { name } else { without }
}

fn create_user(user: &UserInput) -> Result<String, DriverError> {
    let mut options = Vec::new();
    if !user.role {
        options.push(flag(user.can_log_in, "LOGIN", "NOLOGIN").to_owned());
        options.extend(user.password.as_ref().map(password));
        if user.expires.is_some() {
            options.push(valid_until(user.expires.as_deref()));
        }
        if user.connection_limit.is_some() {
            options.push(connection_limit(user.connection_limit));
        }
        for (on, name) in [
            (user.create_databases, "CREATEDB"),
            (user.create_users, "CREATEROLE"),
            (user.superuser, "SUPERUSER"),
        ] {
            if on {
                options.push(name.to_owned());
            }
        }
    }
    options.insert(0, format!("CREATE ROLE {}", DDL.name(&user.name)?));
    Ok(format!("{};", options.join("\n  ")))
}

fn edit_user(current: &DatabaseUser, to: &UserInput) -> Result<String, DriverError> {
    let mut statements = Vec::new();
    let mut ident = current.id.clone();
    let renamed = DDL.name(&to.name)?;
    // An md5 password is made with the name, so a new one is set under the new name.
    if to.name != current.name {
        statements.push(format!("ALTER ROLE {ident} RENAME TO {renamed};"));
        ident = renamed;
    }
    let mut options = Vec::new();
    if to.can_log_in != current.can_log_in {
        options.push(flag(to.can_log_in, "LOGIN", "NOLOGIN").to_owned());
    }
    options.extend(to.password.as_ref().map(password));
    if to.expires != current.expires {
        options.push(valid_until(to.expires.as_deref()));
    }
    if to.connection_limit != current.connection_limit {
        options.push(connection_limit(to.connection_limit));
    }
    if to.create_databases != current.create_databases {
        options.push(flag(to.create_databases, "CREATEDB", "NOCREATEDB").to_owned());
    }
    if to.create_users != current.create_users {
        options.push(flag(to.create_users, "CREATEROLE", "NOCREATEROLE").to_owned());
    }
    if to.superuser != current.superuser {
        options.push(flag(to.superuser, "SUPERUSER", "NOSUPERUSER").to_owned());
    }
    if !options.is_empty() {
        options.insert(0, format!("ALTER ROLE {ident}"));
        statements.push(format!("{};", options.join("\n  ")));
    }
    if statements.is_empty() {
        return Err(NOTHING_CHANGED);
    }
    Ok(statements.join("\n"))
}

fn grant_sql(change: &GrantChange, privileges: &str, on: &str) -> String {
    let user = &change.user;
    if change.grant {
        format!("GRANT {privileges} ON {on} TO {user};")
    } else {
        format!("REVOKE {privileges} ON {on} FROM {user};")
    }
}

/// What the SQL of a grant needs from the catalog, where everything a change names was found.
struct GrantCatalog {
    database: String,
    table_privileges: Vec<Privilege>,
    /// The schema of every table.
    schemas: HashMap<String, String>,
    /// The users with the schemas they cannot reach.
    shut_out: HashSet<(String, String)>,
}

fn grants_sql(changes: &[GrantChange], catalog: &GrantCatalog) -> Result<String, DriverError> {
    let GrantCatalog {
        database,
        table_privileges,
        schemas,
        shut_out,
    } = catalog;
    let mut gates = Vec::new();
    let mut statements = Vec::new();
    for (change, targets) in by_user_and_privileges(changes) {
        let mut tables: Vec<&str> = Vec::new();
        for target in targets {
            let gate = match target {
                GrantTarget::Database => {
                    let privileges = known_privileges(&change.privileges, DATABASE)?;
                    let on = format!("DATABASE {database}");
                    statements.push(grant_sql(change, &privileges, &on));
                    None
                }
                GrantTarget::Schema { schema } => {
                    let privileges = known_privileges(&change.privileges, SCHEMA)?;
                    statements.push(grant_sql(change, &privileges, &format!("SCHEMA {schema}")));
                    None
                }
                GrantTarget::FutureTables { schema } => {
                    let privileges = known_privileges(&change.privileges, table_privileges)?;
                    statements.push(format!(
                        "ALTER DEFAULT PRIVILEGES IN SCHEMA {schema} {}",
                        grant_sql(change, &privileges, "TABLES")
                    ));
                    Some(schema)
                }
                GrantTarget::Table { table } => {
                    tables.push(table);
                    schemas.get(table)
                }
                GrantTarget::Server => return Err(NO_SUCH_TARGET),
            };
            if let Some(schema) = gate
                && change.grant
                && shut_out.contains(&(change.user.clone(), schema.clone()))
            {
                let gate = format!("GRANT USAGE ON SCHEMA {schema} TO {};", change.user);
                if !gates.contains(&gate) {
                    gates.push(gate);
                }
            }
        }
        if !tables.is_empty() {
            let privileges = known_privileges(&change.privileges, table_privileges)?;
            statements.push(grant_sql(change, &privileges, &tables.join(", ")));
        }
    }
    if statements.is_empty() {
        return Err(NOTHING_CHANGED);
    }
    gates.extend(statements);
    Ok(gates.join("\n"))
}

async fn set_grants(
    pool: &PgPool,
    changes: &[GrantChange],
    open_gate: bool,
) -> Result<String, DriverError> {
    let known = roles(pool).await?;
    for change in changes {
        if change.user != PUBLIC && !known.iter().any(|role| role.id == change.user) {
            return Err(DriverError::UnknownUser(change.user.clone()));
        }
    }
    let tables: Vec<&str> = changes
        .iter()
        .filter_map(|change| match &change.target {
            GrantTarget::Table { table } => Some(table.as_str()),
            _ => None,
        })
        .collect();
    let rows: Vec<(String, String)> = sqlx::query_as(TABLE_SCHEMAS)
        .bind(&tables)
        .fetch_all(pool)
        .await?;
    let schemas: HashMap<String, String> = rows.into_iter().collect();
    if let Some(unknown) = tables.iter().find(|table| !schemas.contains_key(**table)) {
        return Err(DriverError::UnknownTable((*unknown).to_owned()));
    }
    let every_schema: Vec<String> = sqlx::query_scalar(SCHEMAS).fetch_all(pool).await?;
    for change in changes {
        if let GrantTarget::Schema { schema } | GrantTarget::FutureTables { schema } =
            &change.target
            && !every_schema.contains(schema)
        {
            return Err(DriverError::UnknownSchema(schema.clone()));
        }
    }

    let mut shut_out = HashSet::new();
    if open_gate {
        let gates: HashSet<&String> = changes
            .iter()
            .filter_map(|change| match &change.target {
                GrantTarget::Table { table } => schemas.get(table),
                GrantTarget::FutureTables { schema } => Some(schema),
                _ => None,
            })
            .collect();
        for gate in gates {
            let let_in: Vec<String> = sqlx::query_scalar(LET_IN)
                .bind(gate)
                .fetch_all(pool)
                .await?;
            for change in changes {
                if !let_in.contains(&change.user) {
                    shut_out.insert((change.user.clone(), gate.clone()));
                }
            }
        }
    }
    let database: String = sqlx::query_scalar("SELECT quote_ident(current_database())")
        .fetch_one(pool)
        .await?;
    let catalog = GrantCatalog {
        database,
        table_privileges: Server::load(pool).await?.table_privileges(),
        schemas,
        shut_out,
    };
    grants_sql(changes, &catalog)
}

async fn set_roles(
    pool: &PgPool,
    user: &str,
    grant: &[String],
    revoke: &[String],
) -> Result<String, DriverError> {
    let known = roles(pool).await?;
    for id in [user]
        .into_iter()
        .chain(grant.iter().chain(revoke).map(String::as_str))
    {
        if !known.iter().any(|role| role.id == id) {
            return Err(DriverError::UnknownUser(id.to_owned()));
        }
    }
    let mut statements = Vec::new();
    for row in memberships(pool).await? {
        if row.member == user && revoke.contains(&row.role) {
            let by = row
                .other_grantor
                .map(|grantor| format!(" GRANTED BY {grantor}"))
                .unwrap_or_default();
            statements.push(format!("REVOKE {} FROM {user}{by};", row.role));
        }
    }
    if !grant.is_empty() {
        statements.push(format!("GRANT {} TO {user};", grant.join(", ")));
    }
    if statements.is_empty() {
        return Err(NOTHING_CHANGED);
    }
    Ok(statements.join("\n"))
}

pub(super) async fn change_sql(
    pool: &PgPool,
    change: &AccessChange,
) -> Result<String, DriverError> {
    let find = async |id: &str| {
        users(pool)
            .await?
            .users
            .into_iter()
            .find(|user| user.id == id)
            .ok_or_else(|| DriverError::UnknownUser(id.to_owned()))
    };
    match change {
        AccessChange::CreateUser { user } => create_user(user),
        AccessChange::EditUser { user, to } => edit_user(&find(user).await?, to),
        AccessChange::DropUser { user, release } => {
            let id = find(user).await?.id;
            let drop = format!("DROP ROLE {id};");
            Ok(if *release {
                format!("REASSIGN OWNED BY {id} TO CURRENT_USER;\nDROP OWNED BY {id};\n{drop}")
            } else {
                drop
            })
        }
        AccessChange::SetGrants { changes, open_gate } => {
            set_grants(pool, changes, *open_gate).await
        }
        AccessChange::SetRoles {
            user,
            grant,
            revoke,
        } => set_roles(pool, user, grant, revoke).await,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input() -> UserInput {
        UserInput {
            name: "app".to_owned(),
            host: None,
            role: false,
            password: None,
            can_log_in: true,
            expires: None,
            connection_limit: None,
            create_databases: false,
            create_users: false,
            superuser: false,
        }
    }

    fn app() -> DatabaseUser {
        DatabaseUser {
            id: "app".to_owned(),
            name: "app".to_owned(),
            host: None,
            role: false,
            current: false,
            system: false,
            superuser: false,
            can_log_in: true,
            create_databases: false,
            create_users: false,
            expires: None,
            connection_limit: None,
            properties: Vec::new(),
            member_of: Vec::new(),
            can_edit: true,
            can_drop: true,
            can_grant: true,
        }
    }

    #[test]
    fn creates_a_user_with_what_was_filled_in_and_a_role_with_nothing() {
        let full = UserInput {
            password: Some(NewPassword::new("it's")),
            expires: Some("2027-01-31".to_owned()),
            connection_limit: Some(5),
            create_databases: true,
            ..input()
        };
        let role = UserInput {
            role: true,
            ..full.clone()
        };

        assert_eq!(
            create_user(&full).unwrap(),
            "CREATE ROLE \"app\"\n  LOGIN\n  PASSWORD 'it''s'\n  VALID UNTIL '2027-01-31'\n  \
             CONNECTION LIMIT 5\n  CREATEDB;"
        );
        assert_eq!(create_user(&role).unwrap(), "CREATE ROLE \"app\";");
    }

    #[test]
    fn edits_only_what_differs() {
        let mut current = app();
        current.expires = Some("2027-01-31 00:00:00+00".to_owned());
        current.create_users = true;
        let renamed = UserInput {
            name: "App".to_owned(),
            ..input()
        };

        assert_eq!(edit_user(&app(), &input()), Err(NOTHING_CHANGED));
        assert_eq!(
            edit_user(&current, &renamed).unwrap(),
            "ALTER ROLE app RENAME TO \"App\";\nALTER ROLE \"App\"\n  VALID UNTIL 'infinity'\n  \
             NOCREATEROLE;"
        );
    }

    #[test]
    fn writes_the_same_grant_on_several_tables_as_one_statement() {
        let change = |table: &str, grant: bool| GrantChange {
            user: "app".to_owned(),
            target: GrantTarget::Table {
                table: table.to_owned(),
            },
            privileges: vec!["INSERT".to_owned(), "SELECT".to_owned()],
            grant,
        };
        let catalog = GrantCatalog {
            database: "shop".to_owned(),
            table_privileges: TABLE.to_vec(),
            schemas: HashMap::new(),
            shut_out: HashSet::new(),
        };

        let sql = grants_sql(
            &[
                change("public.orders", true),
                change("public.notes", false),
                change("public.customers", true),
            ],
            &catalog,
        );

        assert_eq!(
            sql.unwrap(),
            "REVOKE SELECT, INSERT ON public.notes FROM app;\n\
             GRANT SELECT, INSERT ON public.orders, public.customers TO app;"
        );
    }
}
