//! Users and permissions on every server engine: runs against the seeded databases from
//! `pnpm db:up` with `pnpm test:db`.

use std::sync::Arc;

use dbrew_core::{
    AccessCell, AccessChange, AccessGrid, AccessRow, AiAccess, Connection, DatabaseUser, Engine,
    GrantChange, GrantTarget, NewPassword, StructureChange, UserInput,
};
use dbrew_drivers::{Driver, DriverError, Sessions, connect};

mod common;

use common::{Server, password, rows};

const POSTGRES: Server = Server {
    engine: Engine::Postgres,
    port: 54320,
};
const MYSQL: Server = Server {
    engine: Engine::Mysql,
    port: 33061,
};
const MARIADB: Server = Server {
    engine: Engine::Mariadb,
    port: 33062,
};

/// The user that may do everything.
fn root(server: &Server) -> &'static str {
    match server.engine {
        Engine::Postgres => "dbrew",
        _ => "root",
    }
}

fn table_id(server: &Server, table: &str) -> String {
    match server.engine {
        Engine::Postgres => format!("public.{table}"),
        _ => format!("`shop`.`{table}`"),
    }
}

fn schema_id(server: &Server, reporting: bool) -> &'static str {
    match (server.engine, reporting) {
        (Engine::Postgres, false) => "public",
        (Engine::Postgres, true) => "reporting",
        (_, false) => "`shop`",
        (_, true) => "`reporting`",
    }
}

async fn as_user(server: &Server, user: &str) -> Arc<dyn Driver> {
    server.driver(&server.config(user, "shop")).await
}

async fn find(driver: &Arc<dyn Driver>, name: &str) -> DatabaseUser {
    let users = driver.users().await.unwrap().users;
    users
        .into_iter()
        .find(|user| user.name == name)
        .unwrap_or_else(|| panic!("no user {name}"))
}

fn row<'a>(grid: &'a AccessGrid, name: &str) -> &'a AccessRow {
    grid.rows
        .iter()
        .find(|row| row.name == name)
        .unwrap_or_else(|| panic!("no row {name}"))
}

fn cell<'a>(row: &'a AccessRow, privilege: &str) -> &'a AccessCell {
    row.cells
        .iter()
        .find(|cell| cell.privilege == privilege)
        .unwrap_or_else(|| panic!("no cell {privilege}"))
}

fn input(name: &str) -> UserInput {
    UserInput {
        name: name.to_owned(),
        host: None,
        role: false,
        password: Some(NewPassword::new("first")),
        can_log_in: true,
        expires: None,
        connection_limit: None,
        create_databases: false,
        create_users: false,
        superuser: false,
    }
}

fn grant(user: &str, target: GrantTarget, privileges: &[&str], grant: bool) -> GrantChange {
    GrantChange {
        user: user.to_owned(),
        target,
        privileges: privileges.iter().map(|&name| name.to_owned()).collect(),
        grant,
    }
}

async fn change(driver: &Arc<dyn Driver>, change: AccessChange) -> String {
    let sql = driver
        .structure_sql(&StructureChange::Access { change })
        .await
        .unwrap();
    driver
        .run_query("change", &sql)
        .await
        .unwrap_or_else(|error| panic!("{error}: {sql}"));
    sql
}

async fn drop_if_there(driver: &Arc<dyn Driver>, name: &str) {
    let users = driver.users().await.unwrap().users;
    for user in users.into_iter().filter(|user| user.name == name) {
        change(
            driver,
            AccessChange::DropUser {
                user: user.id,
                release: true,
            },
        )
        .await;
    }
}

async fn logs_in(
    server: &Server,
    user: &str,
    secret: &str,
) -> Result<Arc<dyn Driver>, DriverError> {
    // MySQL lets nobody into a database they have no permission on.
    let database = match server.engine {
        Engine::Postgres => "shop",
        _ => "",
    };
    connect(
        server.engine,
        &server.config(user, database),
        &password(secret),
        None,
    )
    .await
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn says_that_a_permission_comes_through_a_role() {
    for (server, via) in [
        (&POSTGRES, "dbrew_reporting"),
        (&MYSQL, "dbrew_reporting on reporting.*"),
        (&MARIADB, "dbrew_reporting on reporting.*"),
    ] {
        let driver = as_user(server, root(server)).await;
        let analyst = find(&driver, "dbrew_analyst").await;

        let grid = driver
            .user_access(&analyst.id, schema_id(server, true))
            .await
            .unwrap();

        let view = row(&grid, "customer_revenue");
        let select = cell(view, "SELECT");
        assert_eq!(
            (select.granted, &select.via),
            (false, &vec![via.to_owned()])
        );
        assert!(cell(view, "INSERT").via.is_empty());
        assert!(!view.gated);
        driver.close().await;
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn tells_roles_from_users_and_who_is_in_them() {
    for server in [&POSTGRES, &MYSQL, &MARIADB] {
        let driver = as_user(server, root(server)).await;

        let role = find(&driver, "dbrew_reporting").await;
        let analyst = find(&driver, "dbrew_analyst").await;

        assert!(role.role && !role.can_log_in, "{role:?}");
        assert!(!analyst.role && analyst.can_log_in, "{analyst:?}");
        assert_eq!(analyst.member_of, [role.id]);
        driver.close().await;
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn lets_the_grant_option_change_only_its_own_permission() {
    for server in [&POSTGRES, &MYSQL, &MARIADB] {
        let driver = as_user(server, "dbrew_admin").await;
        let changeable = async |table: &str| {
            let grid = driver.table_access(&table_id(server, table)).await.unwrap();
            let cells = &row(&grid, "dbrew_analyst").cells;
            cells
                .iter()
                .filter(|cell| cell.can_change)
                .map(|cell| cell.privilege)
                .collect::<Vec<_>>()
        };

        assert_eq!(changeable("orders").await, ["SELECT"]);
        assert!(changeable("customers").await.is_empty());
        driver.close().await;
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn does_not_offer_to_manage_users_without_the_right_to() {
    let driver = as_user(&POSTGRES, "dbrew_readonly").await;
    let list = driver.users().await.unwrap();
    let others = list.users.iter().filter(|user| !user.current);

    assert!(!list.can_create);
    assert!(others.clone().count() > 0);
    assert!(
        others
            .into_iter()
            .all(|user| !user.can_edit && !user.can_drop)
    );
    driver.close().await;

    for server in [&MYSQL, &MARIADB] {
        let driver = as_user(server, "dbrew_readonly").await;

        let error = driver.users().await.unwrap_err();

        assert!(matches!(error, DriverError::Forbidden(_)), "{error:?}");
        driver.close().await;
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn creates_a_user_grants_revokes_edits_and_drops_it() {
    let name = "it's a \"test\\user\"";
    let renamed = "dbrew_test_renamed";
    for server in [&POSTGRES, &MYSQL, &MARIADB] {
        let driver = as_user(server, root(server)).await;
        drop_if_there(&driver, name).await;
        drop_if_there(&driver, renamed).await;
        let orders = table_id(server, "orders");
        let on_orders = GrantTarget::Table {
            table: orders.clone(),
        };

        change(
            &driver,
            AccessChange::CreateUser {
                user: UserInput {
                    connection_limit: Some(7),
                    create_databases: true,
                    create_users: true,
                    ..input(name)
                },
            },
        )
        .await;
        let user = find(&driver, name).await;
        assert_eq!(
            (
                user.connection_limit,
                user.create_databases,
                user.create_users,
                user.can_log_in,
                user.role
            ),
            (Some(7), true, true, true, false)
        );

        change(
            &driver,
            AccessChange::SetGrants {
                changes: vec![grant(
                    &user.id,
                    on_orders.clone(),
                    &["SELECT", "INSERT"],
                    true,
                )],
                open_gate: true,
            },
        )
        .await;
        let grid = driver.table_access(&orders).await.unwrap();
        let granted: Vec<&str> = row(&grid, name)
            .cells
            .iter()
            .filter(|cell| cell.granted)
            .map(|cell| cell.privilege)
            .collect();
        assert_eq!(granted, ["SELECT", "INSERT"]);
        let session = logs_in(server, name, "first").await.unwrap();
        assert!(session.table_page(&orders, &rows(1)).await.is_ok());
        session.close().await;

        change(
            &driver,
            AccessChange::SetGrants {
                changes: vec![grant(&user.id, on_orders, &["SELECT", "INSERT"], false)],
                open_gate: true,
            },
        )
        .await;
        let grid = driver.table_access(&orders).await.unwrap();
        assert!(row(&grid, name).cells.iter().all(|cell| !cell.granted));

        change(
            &driver,
            AccessChange::EditUser {
                user: user.id,
                to: UserInput {
                    password: Some(NewPassword::new("it's \\ second")),
                    ..input(renamed)
                },
            },
        )
        .await;
        let user = find(&driver, renamed).await;
        assert_eq!(
            (
                user.connection_limit,
                user.create_databases,
                user.create_users
            ),
            (None, false, false)
        );
        assert!(logs_in(server, renamed, "first").await.is_err());
        let session = logs_in(server, renamed, "it's \\ second").await.unwrap();
        session.close().await;

        change(
            &driver,
            AccessChange::DropUser {
                user: user.id,
                release: true,
            },
        )
        .await;
        let users = driver.users().await.unwrap().users;
        assert!(users.iter().all(|user| user.name != renamed));
        driver.close().await;
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn gives_a_role_that_works_at_the_next_login_and_takes_it_away() {
    let (name, role) = ("dbrew_test_member", "dbrew_test_role");
    for server in [&POSTGRES, &MYSQL, &MARIADB] {
        let driver = as_user(server, root(server)).await;
        drop_if_there(&driver, name).await;
        drop_if_there(&driver, role).await;
        for user in [
            input(name),
            UserInput {
                role: true,
                password: None,
                can_log_in: false,
                ..input(role)
            },
        ] {
            change(&driver, AccessChange::CreateUser { user }).await;
        }
        let (user_id, role_id) = (find(&driver, name).await.id, find(&driver, role).await.id);
        let orders = table_id(server, "orders");
        let target = GrantTarget::Table {
            table: orders.clone(),
        };
        change(
            &driver,
            AccessChange::SetGrants {
                changes: vec![grant(&role_id, target, &["SELECT"], true)],
                open_gate: false,
            },
        )
        .await;
        let roles = |grant: &[&String], revoke: &[&String]| AccessChange::SetRoles {
            user: user_id.clone(),
            grant: grant.iter().map(|&id| id.clone()).collect(),
            revoke: revoke.iter().map(|&id| id.clone()).collect(),
        };

        change(&driver, roles(&[&role_id], &[])).await;
        let session = logs_in(server, name, "first").await.unwrap();
        assert!(session.table_page(&orders, &rows(1)).await.is_ok());
        session.close().await;

        change(&driver, roles(&[], &[&role_id])).await;
        assert!(find(&driver, name).await.member_of.is_empty());
        let session = logs_in(server, name, "first").await.unwrap();
        assert!(session.table_page(&orders, &rows(1)).await.is_err());
        session.close().await;

        drop_if_there(&driver, name).await;
        drop_if_there(&driver, role).await;
        driver.close().await;
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn grants_on_the_places_above_a_table() {
    let name = "dbrew_test_places";
    for server in [&POSTGRES, &MYSQL, &MARIADB] {
        let driver = as_user(server, root(server)).await;
        drop_if_there(&driver, name).await;
        change(&driver, AccessChange::CreateUser { user: input(name) }).await;
        let user = find(&driver, name).await.id;
        let schema = schema_id(server, false).to_owned();
        let places: Vec<(GrantTarget, &str)> = match server.engine {
            Engine::Postgres => vec![
                (GrantTarget::Database, "TEMPORARY"),
                (
                    GrantTarget::Schema {
                        schema: schema.clone(),
                    },
                    "CREATE",
                ),
                (
                    GrantTarget::FutureTables {
                        schema: schema.clone(),
                    },
                    "SELECT",
                ),
            ],
            _ => vec![
                (GrantTarget::Server, "SELECT"),
                (
                    GrantTarget::Schema {
                        schema: schema.clone(),
                    },
                    "INSERT",
                ),
            ],
        };

        for grants in [true, false] {
            change(
                &driver,
                AccessChange::SetGrants {
                    changes: places
                        .iter()
                        .map(|(target, privilege)| {
                            grant(&user, target.clone(), &[privilege], grants)
                        })
                        .collect(),
                    open_gate: false,
                },
            )
            .await;
            let grid = driver.user_access(&user, &schema).await.unwrap();
            for (target, privilege) in &places {
                let row = grid.rows.iter().find(|row| row.target == *target).unwrap();
                assert_eq!(cell(row, privilege).granted, grants, "{target:?}");
            }
        }
        drop_if_there(&driver, name).await;
        driver.close().await;
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn names_a_schema_with_a_wildcard_in_it_exactly() {
    let name = "dbrew_test_wildcard";
    for server in [&MYSQL, &MARIADB] {
        let driver = as_user(server, root(server)).await;
        drop_if_there(&driver, name).await;
        driver
            .run_query("setup", "CREATE DATABASE IF NOT EXISTS `dbrew_wild`")
            .await
            .unwrap();
        change(&driver, AccessChange::CreateUser { user: input(name) }).await;
        let user = find(&driver, name).await.id;
        let set = |grants: bool| AccessChange::SetGrants {
            changes: vec![grant(
                &user,
                GrantTarget::Schema {
                    schema: "`dbrew_wild`".to_owned(),
                },
                &["SELECT"],
                grants,
            )],
            open_gate: false,
        };

        let sql = change(&driver, set(true)).await;
        assert!(sql.contains("ON `dbrew\\_wild`.*"), "{sql}");
        let grid = driver.user_access(&user, "`dbrew_wild`").await.unwrap();
        assert!(cell(row(&grid, "All Tables"), "SELECT").granted);
        change(&driver, set(false)).await;

        // A grant someone wrote without the backslash is taken away as it was written.
        let account = format!("'{name}'@'%'");
        driver
            .run_query(
                "setup",
                &format!("GRANT SELECT ON `dbrew_wild`.* TO {account}"),
            )
            .await
            .unwrap();
        let sql = change(&driver, set(false)).await;
        assert!(sql.contains("ON `dbrew_wild`.*"), "{sql}");

        drop_if_there(&driver, name).await;
        driver
            .run_query("cleanup", "DROP DATABASE `dbrew_wild`")
            .await
            .unwrap();
        driver.close().await;
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn opens_the_schema_only_for_who_cannot_reach_it() {
    let driver = as_user(&POSTGRES, "dbrew").await;
    let name = "dbrew_test_gate";
    drop_if_there(&driver, name).await;
    change(&driver, AccessChange::CreateUser { user: input(name) }).await;
    let table = "reporting.customer_revenue";
    let grid = driver.table_access(table).await.unwrap();
    let sql = async |user: &str, open_gate: bool| {
        let target = GrantTarget::Table {
            table: table.to_owned(),
        };
        driver
            .structure_sql(&StructureChange::Access {
                change: AccessChange::SetGrants {
                    changes: vec![grant(user, target, &["SELECT"], true)],
                    open_gate,
                },
            })
            .await
            .unwrap()
    };

    assert!(row(&grid, name).gated);
    assert!(!row(&grid, "dbrew_analyst").gated);
    assert_eq!(
        sql(name, true).await,
        format!("GRANT USAGE ON SCHEMA reporting TO {name};\nGRANT SELECT ON {table} TO {name};")
    );
    assert_eq!(
        sql(name, false).await,
        format!("GRANT SELECT ON {table} TO {name};")
    );
    assert_eq!(
        sql("dbrew_analyst", true).await,
        format!("GRANT SELECT ON {table} TO dbrew_analyst;")
    );
    drop_if_there(&driver, name).await;
    driver.close().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn does_not_offer_to_revoke_what_someone_else_granted() {
    let owner = as_user(&POSTGRES, "dbrew").await;
    let admin = as_user(&POSTGRES, "dbrew_admin").await;
    let name = "dbrew_test_grantor";
    drop_if_there(&owner, name).await;
    change(&owner, AccessChange::CreateUser { user: input(name) }).await;
    let user = find(&owner, name).await.id;
    let set = |grants: bool| {
        let target = GrantTarget::Table {
            table: "public.orders".to_owned(),
        };
        AccessChange::SetGrants {
            changes: vec![grant(&user, target, &["SELECT"], grants)],
            open_gate: false,
        }
    };
    change(&admin, set(true)).await;

    let select = async |driver: &Arc<dyn Driver>| {
        let grid = driver.table_access("public.orders").await.unwrap();
        let select = cell(row(&grid, name), "SELECT");
        (select.granted, select.via.clone())
    };

    assert_eq!(
        select(&owner).await,
        (false, vec!["a grant by dbrew_admin".to_owned()])
    );
    assert_eq!(select(&admin).await, (true, Vec::new()));
    change(&admin, set(false)).await;
    drop_if_there(&owner, name).await;
    admin.close().await;
    owner.close().await;
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn never_puts_a_name_that_is_not_in_the_catalog_into_the_sql() {
    for server in [&POSTGRES, &MYSQL, &MARIADB] {
        let driver = as_user(server, root(server)).await;
        let analyst = find(&driver, "dbrew_analyst").await.id;
        let injected = "x; DROP TABLE orders";
        let orders = GrantTarget::Table {
            table: table_id(server, "orders"),
        };
        let table = GrantTarget::Table {
            table: injected.to_owned(),
        };
        let schema = GrantTarget::Schema {
            schema: injected.to_owned(),
        };
        let changes = [
            grant(injected, orders.clone(), &["SELECT"], true),
            grant(&analyst, table, &["SELECT"], true),
            grant(&analyst, schema, &["CREATE"], true),
            grant(&analyst, orders, &[injected], true),
        ];

        for change in changes {
            let change = StructureChange::Access {
                change: AccessChange::SetGrants {
                    changes: vec![change],
                    open_gate: true,
                },
            };
            assert!(driver.structure_sql(&change).await.is_err(), "{change:?}");
        }
        let roles = StructureChange::Access {
            change: AccessChange::SetRoles {
                user: analyst,
                grant: vec![injected.to_owned()],
                revoke: Vec::new(),
            },
        };
        assert!(driver.structure_sql(&roles).await.is_err());
        driver.close().await;
    }
}

#[tokio::test]
#[ignore = "needs pnpm db:up"]
async fn shows_no_password_and_runs_only_what_was_shown() {
    let name = "dbrew_test_masked";
    let sessions = Sessions::default();
    let connection = Connection {
        id: "c1".to_owned(),
        name: None,
        project_id: None,
        engine: Engine::Postgres,
        environment: None,
        ai_access: AiAccess::default(),
        config: POSTGRES.shop(),
    };
    sessions
        .open(&connection, &password("dbrew"), None)
        .await
        .unwrap();
    let driver = sessions.driver("c1").await.unwrap();
    drop_if_there(&driver, name).await;
    let create = StructureChange::Access {
        change: AccessChange::CreateUser { user: input(name) },
    };

    let shown = sessions.structure_sql("c1", &create).await.unwrap();
    let other = sessions
        .run_change("c1", "run", &create, "CREATE ROLE other;")
        .await;
    sessions
        .run_change("c1", "run", &create, &shown)
        .await
        .unwrap();

    assert_eq!(
        shown,
        format!("CREATE ROLE \"{name}\"\n  LOGIN\n  PASSWORD '********';")
    );
    assert!(other.is_err());
    assert!(logs_in(&POSTGRES, name, "first").await.is_ok());
    drop_if_there(&driver, name).await;
    sessions.close("c1").await;
}
