# Architecture

## Overview

DBrew is a [Tauri 2](https://tauri.app) app. The Rust process owns everything that touches the
outside world: database connections, SSH tunnels, the keychain, files and the MCP server. The React
UI runs in the system webview and talks to Rust only through Tauri commands (IPC).

```text
+------------------------------+        IPC (invoke)        +-------------------------------+
|  React UI (apps/desktop/src) |  ----------------------->  |  Tauri shell (src-tauri)      |
|  features/*/api.ts           |  <-----------------------  |  commands/*.rs (thin)         |
+------------------------------+          JSON              +---------------+---------------+
                                                                            |
                                                                            v
                                                            +-------------------------------+
                                                            |  crates/dbrew-core            |
                                                            |  domain logic, no Tauri       |
                                                            +-------------------------------+
```

Everything runs locally (D-013). The MCP server runs inside the app on `127.0.0.1` (D-041,
`crates/dbrew-mcp`); it uses the same store, drivers and open sessions as the commands.

## Layers

| Layer          | Location                  | Responsibility                                | Must not                   |
| -------------- | ------------------------- | --------------------------------------------- | -------------------------- |
| UI             | `apps/desktop/src`        | Rendering, local UI state                     | Talk to databases or files |
| Feature API    | `src/features/<f>/api.ts` | Call generated `commands.*`, adapt for the UI | Hold UI state              |
| Tauri commands | `src-tauri/src/commands/` | Map IPC to core calls, map errors to IPC      | Contain business logic     |
| Core           | `crates/dbrew-core`       | Domain types and logic, unit-tested           | Depend on Tauri            |
| Store          | `crates/dbrew-store`      | Local SQLite app data (D-014), migrations     | Depend on Tauri            |
| Drivers        | `crates/dbrew-drivers`    | Talk to the user's databases (D-016, D-031)   | Depend on Tauri or store   |
| MCP            | `crates/dbrew-mcp`        | MCP tools, HTTP server, approvals (D-041)     | Depend on Tauri            |

New crates go in `crates/` when a piece is big enough or has heavy dependencies of its own (for
example drivers or the MCP server). Add them to the root `Cargo.toml` `[workspace.dependencies]`.

## Typed IPC

Commands are plain `#[tauri::command]` functions in `src-tauri/src/commands/`, registered in
`src-tauri/src/bindings.rs`. tauri-specta generates `apps/desktop/src/bindings.gen.ts` with typed
`commands.*` functions and the Rust types (D-012). Types that cross IPC derive `specta::Type`.
To add a command: write it, add it to `collect_commands!` in `bindings.rs`, run `cargo test` or
`pnpm dev` to regenerate the bindings, then call it from `features/<f>/api.ts`.

## Engines and Drivers

An engine (PostgreSQL, MySQL, MariaDB, SQLite, Redis) is a connector the app can talk to. Everything
engine-specific lives in two places, so the rest of the app works for any engine (D-020, D-030).
[connection-model.html](connection-model.html) shows the model with diagrams and worked examples;
update it when the spec or the stored config changes.

| Piece             | Location                               | What it holds                                      |
| ----------------- | -------------------------------------- | -------------------------------------------------- |
| `Engine` and spec | `crates/dbrew-core/src/engine.rs`      | Label, endpoint, fields, auth methods, coming soon |
| Driver            | `crates/dbrew-drivers/src/<engine>.rs` | Connect, test, list schema, run queries, map types |
| SQL layer         | `crates/dbrew-drivers/src/sql/`        | What every SQL engine shares (below)               |

- `Engine::spec()` is an exhaustive `match`, so a new variant does not compile until it has a spec.
- A spec declares its connection fields: the endpoint (server with a default port, or a file),
  `fields` shown next to it and `auth_methods` with their own fields. Each `Field` has a kind
  (text, number, secret, choice, toggle, file), a default, required, placeholder and hint.
- A connection's `config` is `{ endpoint, authMethod, values, savedSecrets }`: the typed endpoint
  (host, port and SSH tunnel, or a file path), the chosen method, a map of the non-secret field
  values and the names of the secrets kept in the keychain (engine secret fields and the SSH
  password or passphrase). `ConnectionInput::validate` checks it against
  the spec; the UI builds the same rules with Zod in `connection-draft.ts`.
- Every driver implements `Driver` (D-016, D-031): `server_version`, `schema`, `run_query`,
  `run_read_only`, `stop_query`, `close`, and `sql` and `keys`, which lead to the part an engine has (D-056) or give an error. `KeyDriver` has
  `key_page`, `key_value`, `key_change_commands` and `change_key` (D-059). `SqlDriver` has `table_page`,
  `count_rows`, `apply_changes`, `foreign_keys`, `table_details`,
  `schema_structure`, `schema_objects`, `table_structure`, `database_options`, `users`, `table_access`, `user_access`,
  `structure_sql`. The
  factory `dbrew_drivers::connect(engine, config, secrets)` is the one place that maps an `Engine`
  to its driver; commands and the MCP server only use the traits. A driver reads `values` into its
  own settings. PostgreSQL, MySQL (D-044) and SQLite (D-047) have one, MariaDB shares MySQL's (D-046), Redis has keys (D-056). An engine without a driver is `coming_soon` in its spec, so the
  UI lists it disabled with a Coming Soon badge and `connect` answers "not supported yet" (D-034).
- Engines that speak SQL through sqlx share `sql/`: `Relation` builds the page query and the row
  changes of D-035 from the columns an engine read from its catalog (each with the SQL that reads
  it as text, writes it and finds a row by it), `scan.rs` checks a filter (D-036) and cuts out one
  statement, `Results` collects a run (D-039), `Runs` keeps what `stop_query` cancels, `tree`
  builds the schema tree from the engine's catalog rows, `details` works out from an engine's
  index and key rows which keys and columns are unique or indexed (D-045), `structure` writes
  the SQL of a change to the structure from a `Ddl` that says how the engine differs (D-050),
  `access` works out where a permission comes from (D-055) and
  `names` quotes and splits names. An engine says how its SQL differs in
  one `Dialect` (placeholders, the row of defaults, quotes and comments) and keeps only its
  catalog queries, connect options and value conversions in `<engine>.rs`, `<engine>/table.rs`
  and `<engine>/query.rs`. An engine that does not speak SQL (Redis, document stores) implements
  `Driver` on its own, says so with the `language` of its spec and uses none of `sql/`.
- An SSH tunnel is not the driver's business (D-033): `connect` opens it (`tunnel.rs`, `russh`),
  points the config at the forwarded local port and wraps the driver so closing it closes the
  tunnel too. Every engine with a server endpoint gets tunnels this way.
- `Sessions` (managed Tauri state) keeps the open drivers by connection id. `schema` returns a
  generic tree of `SchemaNode`s (`dbrew-core/src/schema.rs`): the driver decides the shape
  (PostgreSQL: schemas, tables with columns, then Views and Functions folders), the UI only maps
  a node's `kind` to an icon (`to-schema-nodes.ts`).
- The UI never branches on an engine id. `cargo test` writes `engines.gen.ts` (every
  `EngineInfo`) next to the bindings; `ConnectionField` renders any declared field. The one
  exception is the logo: `components/engine-icon.tsx` maps each `Engine` to its brand icon in an
  exhaustive record (D-025).

To add an engine:

1. Add the variant to `Engine` and `Engine::ALL`, and its `EngineSpec` (endpoint, fields, auth
   methods) to `Engine::spec()`. Reuse the well-known keys `database` and `user`. No form,
   validation or storage code changes.
2. Add `crates/dbrew-drivers/src/<engine>.rs` implementing `Driver` and `SqlDriver` (on top of
   `sql/`) or `KeyDriver`, register it in the factory and set `coming_soon: false` in the spec.
3. Add a seeded container to `compose.yaml` and `docker/seed/`, and driver tests against it
   (`tests/<engine>.rs`, with the helpers in `tests/common/`).
4. Run `cargo test` to regenerate the bindings and `engines.gen.ts`, add the logo to
   `components/engine-icon.tsx`, then `pnpm check`.
5. Add the engine to `changelog.json`, [product.md](product.md) and the README.

If the engine needs something the spec cannot say yet (a new field kind, a field shown only for
one choice, a connection URL or a second endpoint), extend the spec and `ConnectionField` once for
every engine, following D-030.

## Frontend Structure

```text
src/
  main.tsx                 Entry point
  app/                     App shell (resizable sidebar + main panel), providers, hash routing
  features/<feature>/      api.ts, components, hooks, tests for one feature
  features/gallery/        Component gallery (#/components, dev builds only) for the design system.
                           It imports from the rest of the app, never the reverse (D-024)
  features/command-palette/ Cmd+K: the palette and its search; `app/palette-groups.tsx` fills it
  features/demo/           Demo data of the gallery and the browser build: orders rows, schema tree
  features/table/          The table view of a tab: filter bar, Columns and Sort menus, grid,
                           bottom bar, api.ts (load_table, save_table; demo rows in the browser)
  features/query/          The query view of a tab: SQL editor above the result grid, api.ts
                           (run_query; demo rows in the browser)
  features/structure/      The structure view of a tab: the tables of a schema, the columns,
                           indexes and keys of a table, truncate and drop (D-050)
  features/users/          The users view of a tab, the permission grid and its review dialog,
                           also for the Permissions section of a table (D-055)
  features/keys/           The keys view of a tab: the key tree with its filter, the value of a key,
                           api.ts (load_keys, load_key; demo keys in the browser) (D-056)
  components/ui/           shadcn/ui (generated)
  components/data-grid/    DataGrid on Glide Data Grid, pending changes, clipboard, cell, header
                           and row menus, cell inspector
  components/sql-editor/   SqlEditor, SqlFilterInput, CodeViewer, SqlDiffViewer on Monaco (bundled
                           locally)
  components/tree-view/    Keyboard-navigable TreeView for schemas
  components/*.tsx         Other shared app components (WorkspaceTabs, Shortcut, ...)
  features/connections/    Sidebar: projects, connections (connect, refresh, disconnect, schema
                           tree), drag and drop, project settings, api.ts
  features/connection-dialog/ New and Edit Connection dialog: engine picker, tabs, draft validation
  features/settings/       Settings dialog; the theme, Reconnect and the preferences (restore
                           tabs, row limit, font size, line numbers, check for updates) are saved
                           in the local store
  features/updates/        Update check at startup and in Settings > About (D-042)
  features/diagnostics/    Log helpers for the UI and Copy Diagnostics (D-043)
  hooks/                   Shared hooks (use-hotkey, use-location-hash, use-dark-mode)
  lib/                     Small shared helpers (cn, copy-text, theme-tokens)
  styles/globals.css       Tailwind and theme tokens
  test/                    Test setup and helpers (mockCommands)
  bindings.gen.ts          Generated by tauri-specta, do not edit
  engines.gen.ts           Engine specs, generated with the bindings, do not edit
```

Aliases: `@/` is `apps/desktop/src`, `@repo/` is the repository root (used for `changelog.json`
and the brand assets).

## User Data Across Updates

An update replaces only the app. These keep the user's data safe:

- **Where data lives.** `dbrew.sqlite` in the OS app data folder, secrets in the OS keychain. On
  macOS that is `~/Library/Application Support/app.dbrew.desktop`, on Windows
  `%APPDATA%\app.dbrew.desktop`. Nothing is stored inside the app bundle.
- **Never change the identifier** `app.dbrew.desktop` (or the keychain service name): the data
  folder and the keychain entries are found by it.
- **Migrations only move forward.** Add a new file to `crates/dbrew-store/migrations`; never edit,
  rename or delete one that is in a release. Migrations add tables and columns with defaults;
  dropping or rewriting user data needs a decision first.
- **New fields need defaults.** A field added to a stored JSON value (like `Preferences`, which
  has `#[serde(default)]`) must have a default, so a value saved by an older version still loads.
- **The store backs itself up** before new migrations (`dbrew-backup-NNNN.sqlite`).
- **Test the upgrade before publishing** a release that adds migrations: install the previous
  release, add data, update, check everything is there ([releasing.md](releasing.md)).

## Versioning

The version lives only in the root `Cargo.toml` (`[workspace.package] version`). `tauri.conf.json`
has no version, so Tauri takes it from Cargo. `changelog.json` must have that version as its latest
release; a Vitest test enforces it.

## Current State

- `dbrew-core` has the `Engine` enum with an `EngineSpec` per engine, the connection config and its
  validation, the `SchemaNode` tree, the table types (`table.rs`: `TableQuery`, `TablePage`,
  `RowChange`), `QueryResult` (`query.rs`) and `favicon.rs`, which fetches a project's website icon on request (D-027); `icon_file.rs` reads one from an image file.
  `dbrew-drivers` has the `Driver` trait, `Sessions` and the PostgreSQL driver
  (connect, test, schema tree, SSH tunnels, table pages and row changes, D-035, and `run_query`
  for query tabs, D-039), and the MySQL driver with the same parts (`mysql.rs`, D-044), which
  also serves MariaDB (D-046).
- `dbrew-store` opens `dbrew.sqlite` in the OS app data folder on startup and runs its migrations
  (`crates/dbrew-store/migrations`). It holds `settings` (the theme, `reconnect`, `preferences`
  and the open `tabs`, D-037), `projects` and
  `connections` (D-028), with `is_open` marking the connections to reconnect at startup (D-032),
  and `ssh_hosts`, the SSH server keys the user trusted (D-033). Secrets go through the `SecretStore` trait: `Keychain` (the `keyring` crate) in the app,
  `MemorySecrets` in tests. Keychain calls run in `spawn_blocking`. The Tauri shell manages the
  `Store` as state; commands get it with `State<'_, Store>`. Before it runs new migrations on an
  existing store it copies it to `dbrew-backup-<last migration>.sqlite` next to it.
- The shell registers `tauri-plugin-updater` and `tauri-plugin-process` for updates (D-042) and
  `tauri-plugin-log` for `dbrew.log` in the OS log folder, with a panic hook that logs the panic
  first (D-043). `get_diagnostics` returns the version, the OS and the end of the log.
- `dbrew-mcp` is the MCP server (D-041). `tools.rs` has the database tools on `Mcp` (access check,
  approval, driver lookup, activity log) with no HTTP in it; `workspace.rs` has the tools for
  projects and connections (D-048) and `connection_draft.rs` turns their fields into a
  `ConnectionInput`; `diagram.rs` picks the tables of a diagram and keeps the images (D-049); `server.rs` wraps them with `rmcp`
  and the token check; `service.rs` (`McpService`, managed Tauri state) starts, stops and moves
  the server when the settings change; `approvals.rs` holds what waits for the user:
  changes to approve and connections to save, and diagrams the UI draws. The tools reach the app through the `AppUi` trait.
  The shell passes a callback for `McpEvent`: it emits the typed event `mcp-approvals-changed` and
  brings the window to the front, or emits `workspace-changed`, on which `useConnectionStore` adds
  the new projects and connections. `Sessions` is cheap to clone, so the commands and the MCP server share the
  open drivers. In the UI, `features/mcp` has the Settings > MCP page, `McpApprovalDialog`,
  mounted in the app shell, and `useMcpConnectionDrafts`, from which the app shell opens the
  `ConnectionDialog` with a `proposal`, and `useMcpDiagrams`, which draws with
  `features/diagram/draw-mcp-diagram.ts`.
- Test databases for driver work: `compose.yaml` (see [development.md](development.md));
  `pnpm test:db` runs the driver and MCP tests against them.
- The desktop app opens on the app shell: a resizable, collapsible sidebar (`Cmd/Ctrl+B`) with
  projects and connections, and a main panel with table tabs. With no tab open the main panel shows
  the welcome screen (engines from `engines.gen.ts`, latest release). `useConnectionStore` loads
  projects and connections from the store, updates React state at once and saves every change
  through one queue, so writes land in order. Outside the desktop app (`pnpm dev:web`) it shows the
  demo data in `features/connections/demo-connections.ts` (schemas from `features/demo`) and saves
  nothing.
- Opening a connection in the sidebar connects it (`open_connection`, then `load_schema`) and
  shows its schema tree; the row shows connecting, connected or failed with the database message
  and Retry. Its menu has Refresh and Disconnect. A secret that is not saved is asked for in
  `ConnectionSecretsDialog` (`open_connection` answers `secretsNeeded`), and an SSH server key
  that is not trusted yet in `HostKeyDialog` (`hostKeyNeeded`). With Settings > Reconnect
  on, startup reopens the connections that were open (`connections_to_reconnect`), without asking
  for secrets or host keys (D-032).
- A table or view opens a tab with `features/table/table-view.tsx`: `load_table` reads one page
  (columns, filter, sort, limit, offset) and `save_table` applies the pending changes in one
  transaction (D-035, D-036). Every open tab stays mounted and is hidden with CSS, so its filter,
  sort, columns and unsaved changes survive switching tabs. The open tabs are saved and come back
  at the next start when Settings > Restore Tabs is on (D-037).
- New Query (right-click a connection, a table or a view, or the plus next to the tabs) opens a
  query tab with `features/query/query-view.tsx`: `SqlEditor` above a `DataGrid`, split by a
  `PanelHandle`. `run_query` runs the statement under the cursor or the selection and returns a
  `QueryResult`; `stop_query` cancels that run by the id the UI gave it (D-039). Sample statements
  for the table a tab was opened on come from `sample-statements.ts`. The SQL text lives in the saved tab. Every tab view is lazy and has its
  own `Suspense`, so loading one never suspends the others.
- View Diagram (right-click a connection) opens a diagram tab with
  `features/diagram/diagram-view.tsx` (D-045). The tables come from the schema tree the sidebar
  already loaded, the relations from `load_foreign_keys` (`ForeignKey` with `unique` and
  `nullable`, which decide the line ends) and the badges and row estimates from
  `load_table_details` (`TableDetails`). Pure modules do the work: `diagram-model.ts` (tables,
  hidden tables, Keys Only, search), `diagram-layout.ts` (automatic positions), `diagram-scene.ts`
  (geometry and hit testing), `viewport.ts` (pan, zoom, fit) and `paint-diagram.ts`, which draws
  a scene on any 2D canvas context: `diagram-canvas.tsx` uses it for the screen and
  `diagram-image.ts` for the PNG of the whole diagram. Save Image asks for the path with
  `tauri-plugin-dialog` and writes it with the `save_file` command (`commands/files.rs`); in the
  browser build it downloads. Table positions, hidden tables and the mode live in the saved tab.
- Structure (right-click a connection, a schema, a table or a view) opens the structure tab of
  the connection with `features/structure/structure-view.tsx` (D-050). `load_schema_structure`
  returns a `SchemaStructure` (`dbrew-core/src/structure.rs`): the relations of one schema with
  sizes, comment, engine properties as label and value pairs, and what the user may do;
  `load_schema_objects` its functions, triggers and enum types with their source (D-053,
  `<engine>/objects.rs`);
  `load_table_structure` the columns, indexes, foreign keys and checks of one table. `useRowCounts`
  (`features/table`) keeps the exact counts for this tab and the table view (`count_rows`, D-052). A change is a
  `StructureChange`: `structure_change_sql` returns its SQL, built in the driver from names it
  looked up in the catalog (`<engine>/structure.rs` implements the `Structures` trait of
  `sql/structure.rs`, which writes most of it from the engine's `Ddl`), the dialog shows it,
  and `run_query` runs exactly that text. The tab saves only where it is (schema, table, section and the open function).
- Users (right-click a connection whose spec has `manages_users`) opens the users tab with
  `features/users/users-view.tsx` (D-055). `load_users` lists users and roles, `load_user_access`
  and `load_table_access` return an `AccessGrid` (`dbrew-core/src/access.rs`), read by
  `<engine>/access.rs`. `PermissionsPanel` loads a grid, `useEdits` keeps the pending ticks per grid
  for the whole tab, `access-model.ts` turns them into a `setGrants` change. A change with a
  password runs through `run_password_change`, every other one through `run_query`.
- Keys (a click on the `keys` node of a connection whose `language` is not SQL) opens the keys
  tab with `features/keys/keys-view.tsx` (D-056). `load_keys` lists keys and `load_key` reads one;
  both come in pages with a cursor, which `usePages` puts together. `toKeyTree` in `key-model.ts`
  groups the names. The tab saves the filter, the type and the open key. Edits wait in
  `useKeyEdits`, by key; `key-change-model.ts` turns them into a `KeyChange`, `key_change_commands`
  gives its commands and `change_key` runs them (D-059).
- Create Database (right-click an open connection whose spec has `creates_databases`) opens
  `CreateDatabaseForm` from the app shell (D-054). It is a `StructureChange` like any other, so
  `structure_change_sql` writes the SQL and `run_query` runs it; `load_database_options` gives the
  encodings with their collations. Then `add_database_connection` copies the connection with its
  secrets inside Rust (`Store::add_database_connection`), or answers null when the connection
  shows every database, and `addDatabase` in `use-connection-store.ts` opens the copy or refreshes.
- New Connection (sidebar menu, a project's menu or `Cmd/Ctrl+Shift+N`) opens a two-step dialog in
  `features/connection-dialog`: pick the engine, then the settings (Main and SSH tabs). Edit
  Connection (right-click a connection) opens the same dialog on the settings step. The form is a
  plain draft object validated by Zod in `connection-draft.ts`; the endpoint, the engine's fields
  and its auth methods come from the spec and render through `ConnectionField` (D-030). File
  paths (SQLite file, SSH key) have a Choose File button that uses `tauri-plugin-dialog` (D-029).
  Test Connection validates the form, then really connects (`test_connection`) and shows the
  server version and the time it took, or the database message. When editing, an empty secret
  falls back to the saved one. Rust decides what to ask first (unsaved secrets, an unknown SSH
  server key), the same way as for opening a connection.
- Duplicate (right-click a connection) is `duplicateConnection` in `use-connection-store.ts`: it
  creates the copy with `create_connection`, no secrets and an empty `savedSecrets`, so opening it
  asks for them, then saves the order with the copy right below the original. `copy-name.ts`
  picks the name.
- `Cmd/Ctrl+,` opens the settings dialog (General, Appearance, MCP, About, one page per project).
  Every control in it is saved and works; a setting that does nothing yet is not shown.
- `#/components` opens the component gallery (dev builds only, linked from Settings > About): every shadcn/ui component, the shared app components,
  the data grid, the SQL editor and a workbench mockup with demo data. Load the grid and editor
  lazily (`React.lazy`): Monaco alone is about 4 MB.
