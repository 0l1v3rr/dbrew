# Roadmap

Rough order, not dates. Each milestone should end with a usable app.

## 0.1: Foundation (done)

- Monorepo, tooling, CI, docs, brand pack, What's New from `changelog.json`.
- Typed IPC (D-012), test setup (D-017), test databases (`compose.yaml`).
- Liquid Glass app icon for macOS 26.

## 0.2: Connections

- Projects and environments in a sidebar, with names, icons and colors. Done: the sidebar,
  drag and drop and project settings, saved in the local store.
- `dbrew-drivers` crate with the `Driver` trait (D-020, D-031), PostgreSQL as the first driver.
  Done: connect, test, schema tree (schemas, tables, columns, views, functions), refresh,
  disconnect, reconnect at startup (D-032).
- Add, edit and test a PostgreSQL connection. Secrets in the keychain. Started: the New
  Connection dialog saves and edits every engine with SSH settings, passwords in the keychain
  (D-028). Done for PostgreSQL: a real Test Connection, also through an SSH tunnel (D-033).
- Local SQLite store (D-014). Done: settings, projects and connections.

## 0.3: Browse

- Schema tree: indexes and the other databases of a server (schemas, tables and columns came in
  0.2). Done another way: the Structure tab lists tables with their sizes and shows the columns,
  indexes and foreign keys of a table, and creates, changes, truncates and drops them (D-050,
  D-051). Extras are in
  [ideas.md](ideas.md).
- Grid prototype (D-015), then a data grid with sorting, filtering and paging. Done for
  PostgreSQL: the table view with a SQL filter, multi-column sort, column picker, paging and a row
  limit per tab (D-035 to D-038).

## 0.4: MCP

- Done for PostgreSQL: the MCP server inside the app with `list_connections`, `describe_schema`,
  `query` and `execute`, per-connection AI access, approval of changes on production, the
  activity log and Settings > MCP (D-041).
- Done: projects and connections through MCP, saved by the user in the form (D-048).
- Next: live updates of the activity list.

## 0.5: Edit

- In-place editing, multi-row changes, copy and paste. Done as text editing: edit, add,
  duplicate and delete rows, saved in one transaction.
- Done: Review SQL, a confirmation with the SQL before saving on a production connection, and a
  question before an `UPDATE` or `DELETE` without a `WHERE` (D-060).
- Done: editors for dates, booleans, enums and JSON (D-061), foreign keys that open their row
  (D-062).

## 0.6: SQL and ERD

- SQL editor with history and snippets. Done for PostgreSQL: query tabs that run any SQL and
  show the rows or the rows affected, with Stop and sample statements (D-039). Next: history,
  snippets.
- ERD view. Done: the diagram tab (D-045). Extras are in [ideas.md](ideas.md).

## 0.7: MVP Release (done)

- Updates from GitHub Releases (D-042), a backup of the store before new migrations, the local log
  file and Copy Diagnostics (D-043), the README with a screenshot.
- The repo is public; v0.7.0 is the first public release.

## Redis (done)

Browsing first, read only (D-056). Each step can be reviewed on its own, and `pnpm check` passes
after each.

1. **Test data.** Done: every `pnpm db:up` creates `dbrew_readonly` again, which Redis forgets when
   its container restarts, and renews the keys with a TTL.
2. **Split the trait.** Done: `SqlDriver` out of `Driver`, reached through `Driver::sql()`. No
   change in behavior.
3. **Driver.** Done: `redis.rs` with `KeyDriver`, the engine spec, Redis can be picked and shows
   its database with the number of keys in the sidebar.
4. **IPC and sidebar.** Done: `load_keys` and `load_key`, a `keys` kind of saved tab, menus without
   the SQL items.
5. **Keys tab.** Done: `features/keys/`. `TreeView` draws only the visible rows of a long list.
6. **Finish.** The Redis cases of [test-data.md](test-data.md#redis) in the running app.

TLS (D-057), commands in the query tab and through MCP (D-058) and editing keys (D-059) are done too.
What is left is in [ideas.md](ideas.md) under Redis extras.

## Later

- MySQL: done, with everything PostgreSQL has (D-044).
- MariaDB: done, on the MySQL driver (D-046).
- SQLite: done, with everything PostgreSQL has (D-047).
- Themes.
- Apple and Windows code signing (D-042).
- Opt-in remote crash reporting (D-P10).
- End-to-end tests on Linux and Windows CI.
