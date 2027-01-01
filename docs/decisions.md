# Decisions

Numbered, never renumbered. Status is **Accepted** or **Proposed**. To change an accepted
decision, add a new one that supersedes it. Proposed decisions keep their `D-P` id and get a new
`D-0xx` id when accepted.

## Accepted

**D-001: Tauri 2 with a Rust backend and a React frontend.** Small binaries using the system
webview; Rust for drivers, SSH and the MCP server; React for the rich grid and editor UI.

**D-002: One monorepo with pnpm workspaces and a Cargo workspace.** `apps/*` for apps, `crates/*`
for Rust libraries, `packages/*` reserved for shared TS packages. No Turborepo until there is more
than one TS package that needs it.

**D-003: Business logic lives in Tauri-free crates.** `src-tauri` only maps IPC to core calls. This
keeps logic testable and lets the MCP server reuse it.

**D-004: External data is validated with Zod.** Anything the app reads from outside (JSON files,
user input, clipboard, imported files) is parsed with Zod. Command results are typed by D-012.

**D-005: shadcn/ui with Tailwind CSS 4.** Preset `b1Z6BvK9Q` (Base UI, `base-vega`, Zinc + Blue,
Inter, Lucide). Generated components are not edited by hand.

**D-006: One version number.** It lives in the root `Cargo.toml` `[workspace.package]`.
`tauri.conf.json` and `package.json` files carry none.

**D-007: Changelog as JSON.** `changelog.json` has `unreleased` and `releases`; the app shows it in
What's New. A test keeps its latest release equal to the app version.

**D-008: MIT license.** Confirmed by Oliver on 2026-12-15.

**D-009: TypeScript 6.0, not 7.** typescript-eslint supports TypeScript up to 6.0 today. Move to 7
when it does.

**D-010: Brand.** Name `dbrew` (display name superseded by D-019), icon "Grid strata", app icon
on Apple's 1024 grid (824 tile) so macOS shows it at the right size. macOS 26 also gets a layered
Liquid Glass icon, `assets/brand/dbrew.icon`, bundled by Tauri next to the `.icns` fallback (its
appearances are D-021).

**D-011: MCP server as a subcommand of the same binary (was D-P01, superseded by D-041).** `dbrew mcp` runs a stdio MCP
server without a window, so AI clients work even when the app is closed. It reads the same
connection store and keychain. Writes are off by default; production connections are read-only
unless the user allows more. The app shows an activity log of every MCP query. Users add it with
for example `claude mcp add dbrew -- /Applications/DBrew.app/Contents/MacOS/dbrew mcp`.

**D-012: Typed IPC with tauri-specta (was D-P05).** Commands are registered in
`src-tauri/src/bindings.rs`; TypeScript bindings are generated into
`apps/desktop/src/bindings.gen.ts` (on `cargo test` and on debug app start). The UI calls
`commands.*` from the bindings. tauri-specta is a release candidate, pinned exactly.

**D-013: Local only, no telemetry (includes D-P08).** All user data stays on the machine. No cloud
services, accounts or sync. The only network traffic goes to databases and SSH hosts the user
configured, and the update check of D-042, which can be turned off. See [product.md](product.md).

**D-014: Local storage (was D-P02).** App data (projects, connections without secrets, history, MCP
log) in a SQLite file in the OS app data folder. Secrets in the OS keychain via the `keyring`
crate.

**D-015: Data grid prototype with Glide Data Grid (was D-P04).** Build a small prototype first
(editing, range selection, copy and paste, 100k rows) before committing. AG Grid is out: range
selection and clipboard are Enterprise features.

**D-016: Built-in drivers (was D-P03).** `sqlx` for PostgreSQL, MySQL and SQLite with runtime
queries (no compile-time macros), `redis` for Redis, behind one `Driver` trait in a
`dbrew-drivers` crate. Drivers are compiled into the app, so there is nothing to download, unlike
DBeaver's per-database JDBC driver downloads. Adding an engine needs a new release; a plugin system
for extra engines can come later if there is demand.

**D-017: Testing strategy.** Rust unit tests next to the code, Vitest with Testing Library for the
UI, real databases from `compose.yaml` for driver tests, WebdriverIO end-to-end tests later. Rules
in [testing.md](testing.md).

**D-018: No CI on push; GitHub Actions only build releases (was part of D-P09).** Checks run
locally: `pnpm check` must pass before every push, for humans and agents. Pushing a `vX.Y.Z` tag
runs `.github/workflows/release.yml`, which builds macOS (Apple Silicon and Intel), Linux and
Windows installers with `tauri-action` into a draft GitHub Release. Confirmed by Oliver on
2026-12-15.

**D-019: Display name DBrew.** The app, window, bundle (`DBrew.app`) and docs say DBrew. Technical
identifiers stay lowercase: the binary and CLI (`dbrew mcp`), crates, packages, the bundle
identifier `app.dbrew.desktop` and the repo. The wordmark in the lockups and the social preview
reads DBrew with the `B` in blue-400. Confirmed by Oliver on 2026-12-15.

**D-020: Engines plug in through one spec and one driver.** Each engine is an `Engine` variant with
an `EngineSpec` in `dbrew-core` and, from 0.2, a module in `dbrew-drivers` that implements the
`Driver` trait (D-016). Commands, the MCP server and the UI never branch on a specific engine; the
UI renders whatever `list_engines` returns. Adding an engine follows the checklist in
[architecture.md](architecture.md#engines-and-drivers).

**D-021: The macOS app icon follows the system appearance.** On macOS 26, `dbrew.icon` has a light
tile for the default appearance and the dark tile for dark mode; the system derives the clear and
tinted looks from the layers. Windows, Linux and older macOS use the dark tile (`icon.ico`,
`icon.icns`, PNGs). `pnpm dev` runs without a bundle, so its Dock icon is always the static
`icon.png`; check the real icon in a built `.app`. Confirmed by Oliver on 2026-12-15.

**D-022: Kebab-case file names, including components.** Every frontend file name is kebab-case:
`engine-list.tsx` exports `EngineList`. Matches the shadcn/ui files and avoids case-only renames on
case-insensitive file systems. Confirmed by Oliver on 2026-12-15.

**D-023: SQL editor on Monaco, bundled locally.** `SqlEditor`, `CodeViewer` and `SqlDiffViewer` use
`monaco-editor` through `@monaco-editor/react`, with `loader.config({ monaco })` so nothing loads
from a CDN (D-013). Only the core editor, the SQL, PostgreSQL, MySQL and Redis grammars and JSON
are registered. Monaco is about 4 MB, so screens that use it are loaded with `React.lazy`.
CodeMirror 6 would be smaller; Monaco was chosen for its VS Code feel (completions, multi-cursor,
diff view). Oliver asked for Monaco on 2026-12-16.

**D-024: Component gallery at `#/components`.** Development builds only (`import.meta.env.DEV`),
linked from Settings > About; release builds leave it out. Every shared component is shown there with
realistic database content, so the design system can be reviewed in the real app. Routing is a
hash check in `App`, not a router library (fits D-P06).

**D-025: Engine logos are the one engine-specific UI code.** `components/engine-icon.tsx` maps each
`Engine` to its full-color logo in an exhaustive `Record<Engine, ...>`, so a new engine fails the
typecheck until it has a logo. The SVGs are the devicon "original" logos (MIT), vendored in
`apps/desktop/src/assets/engines/` with their license. Everything else about engines still comes from
`EngineSpec` (D-020). Logos are trademarks of their owners and only identify the engine. Oliver
asked for colorful engine icons on 2026-12-16.

**D-026: Drag and drop with dnd-kit.** Connections and projects in the sidebar are reordered and
regrouped with `@dnd-kit/react`, which uses pointer events. HTML5 drag and drop would need
`dragDropEnabled: false` on Windows and lose OS file drops (see
[research.md](research.md#drag-and-drop-2026-12-16)). Oliver approved the dependency on 2026-12-16.

**D-027: Project icons from a website only on request (refines D-013).** A project can have a
website URL and an icon. The icon is a local image file or, when the user clicks "From Website",
the site's favicon fetched once from that site. Nothing is fetched automatically. Oliver chose the
opt-in button on 2026-12-16. `dbrew-core::favicon` fetches the page, takes its first
`<link rel="icon">` (then `apple-touch-icon`, then `/favicon.ico`) and keeps the first answer that
is an `image/*` up to 512 KB as a data URL, so the icon never loads from the site again. HTTPS uses
reqwest (already in Tauri's tree) with rustls on ring like sqlx and russh, and the OS trust store
through `rustls-platform-verifier`; Oliver approved these dependencies on 2026-12-17.

**D-028: Connection storage: typed columns plus one JSON config (refines D-014).** `projects` and
`connections` are SQLite tables. What the app queries, sorts or groups by (project, position,
name, engine, environment) is a column; everything about how to reach the database (host, port,
database, user, SSH tunnel, later SSL) is the `config` JSON column, serialized from
`ConnectionConfig` in `dbrew-core`. Passwords, SSH passwords and key passphrases go to the OS
keychain under the app identifier (`app.dbrew.desktop`, D-040), key `connection/<id>/<name>`, and only when the user ticks
Save. When editing, an empty secret keeps the saved one and unticking Save deletes it. The store
touches only the names a connection saves (D-030) and calls the keychain off the async runtime
(`spawn_blocking`), never inside an open SQLite write transaction. Order on failure: create and
edit write the secrets first and the row after (a failed row write removes the secrets it added);
deletes commit the rows first and remove their secrets after, so a failure leaves at most an
orphan keychain entry, never a row that claims a secret the keychain lacks. Rules that
keep old data loading in new versions: new config fields are `Option` or have
`#[serde(default)]`; fields and enum variants are never renamed or removed; a change that cannot
follow these rules ships a SQL migration that rewrites the old rows. A test reads rows in the
first stored format and must never be edited. Oliver asked for a forward-compatible schema on
2026-12-16.

**D-029: Native file pickers with `tauri-plugin-dialog`.** Fields that take a file path (SQLite
file, SSH private key) have a Choose File button that opens the OS picker. The capability grants
only `dialog:allow-open`. The webview cannot read a picked file's path, so a plugin is needed.
Oliver approved the dependency on 2026-12-16.

**D-030: Engines declare their connection fields (refines D-020 and D-028).** Nothing is released
yet, so the structure was set before the first stored row. Research: [research.md](research.md#connection-settings-of-50-databases-2026-12).

- **Spec.** `EngineSpec` in `dbrew-core` holds the label, the endpoint (`Server { default_port }`
  or `File`), `fields` (shown with the endpoint) and `auth_methods`, each with its own fields.
  A `Field` has a key, label, kind (text, number with min and max, secret, choice, toggle, file),
  default, required, placeholder and hint. Keys are camelCase and unique per engine; well-known
  keys are `database` (it names an unnamed connection) and `user`.
- **Shared building blocks** the app itself handles stay typed: `Endpoint::Server { host, port,
ssh }` and `Endpoint::File { path }`, and the SSH tunnel. Later ones (connection URL, TLS,
  more endpoints per engine) are added the same way.
- **Stored config:** `{ endpoint, authMethod, values, savedSecrets }`. `values` is a typed map
  (`FieldValue`: bool, number, text) of the non-secret fields of the engine and the chosen method.
  Secret fields never enter it: their values go to the keychain under
  `connection/<id>/<name>` when the name is in `savedSecrets`, a set that is the one way to say
  "save this secret": secret field keys of the engine and the chosen method, plus `ssh-password`
  or `ssh-passphrase` for the chosen SSH method. Rust validates the config against the spec on
  every save (unknown keys, types, ranges, options, required, secrets in the settings, saved
  names), and the UI builds its Zod checks from the same spec. Drivers read the map into their own typed settings.
- **Stored names are forever:** field keys, auth method ids and choice values are never renamed or
  removed; D-028's rules apply to them too.
- **UI:** `ConnectionField` renders any field, so the dialog never names an engine. The specs reach
  the UI as `engines.gen.ts`, generated from `Engine::ALL` with the bindings, instead of the
  `list_engines` command: the browser build, the gallery and the tests use the real specs.
- **Later, without a storage change:** engine categories and a searchable, grouped picker; fields
  shown only for a choice (`when`, for example Oracle SID or service name); several endpoints per
  engine (MongoDB host or SRV URL); provider presets (Supabase, Neon) as presets of an engine,
  not engines. Anything not stored can be added freely; anything stored must follow D-028.
- **MCP (D-041):** `values` never holds a secret, so the MCP server can show connection settings
  as they are, and a one-prompt connection can be validated by the same Rust code.

Oliver approved the generic structure on 2026-12-16.

**D-031: Drivers, sessions and the schema tree (builds on D-016 and D-020).** Set with the first
driver, PostgreSQL, on 2026-12-17.

- **Trait.** `Driver` is an object-safe async trait (`async-trait`), because open connections of
  different engines live in one map. `connect(engine, config, secrets)` is the only place that
  names an engine; an engine without a driver gets a typed "not supported yet" error. SSH
  tunnels are D-033.
- **Sessions.** `Sessions` keeps one driver per connection id in the Rust process. The UI holds
  only a status (disconnected, connecting, connected, failed) and the last tree.
- **Schema tree.** A driver returns `SchemaNode { id, label, kind, detail, children }`. `kind` is
  a closed set (schema, folder, table, view, function, column with a `DataKind` and a key); the
  driver picks the shape, so the UI draws any engine's tree without knowing the engine. Node ids
  are the engine's own quoted names (`public.orders`); only the saved tabs store them (D-037).
- **Connecting.** One plain connection first, so a refused port or a wrong password fails at once
  with the real message, then a lazy pool (max 4). 10 s timeout. TLS with rustls, `sslmode=prefer`
  and no `.pgpass` or `PG*` environment variables: only what the user typed counts. TLS settings
  become spec fields later.
- **Secrets.** A secret that is not saved is asked for when connecting: `open_connection` answers
  `secretsNeeded { fields }` and the UI asks in one dialog. Typed secrets go to Rust for that one
  call and are never stored or returned.

**D-032: Reconnect at startup.** `connections.is_open` is set when a connection opens and cleared
when the user disconnects, never when the app quits. With Settings > Reconnect on (off by
default), startup reopens the flagged connections and expands them in the sidebar; with it off
the flags are cleared. A reconnect never opens a dialog: a connection that needs a typed secret
stays closed, and one that fails shows its error with Retry and keeps its flag. Clicking a
connection always connects it. Set on 2026-12-17.

**D-033: SSH tunnels with `russh`, per connection (was D-P07).** Set on 2026-12-17.

- **Library.** `russh` 0.66 with the `ring` backend: pure Rust, no system `ssh`, the same crypto
  backend as sqlx.
- **Engine-agnostic.** A tunnel forwards a port on `127.0.0.1` to the database, like `ssh -L`, and
  the driver connects to that port. `dbrew_drivers::connect` opens the tunnel for any engine with
  a server endpoint, so a new driver gets SSH for free and never sees the tunnel. While the
  tunnel is open, other programs on the same computer can reach the forwarded port; they still
  need the database login.
- **Settings stay on the connection** (`Endpoint::Server.ssh`), not in a shared list of tunnels.
  Every connection opens its own SSH session, so any number of tunnels and connections work at
  the same time, also several through one bastion. Saved tunnels that several connections pick
  are an addition for later ([ideas.md](ideas.md)); the stored config can gain them without a
  rewrite.
- **Authentication:** password, private key file (OpenSSH, PEM or PuTTY, with an optional
  passphrase) or the SSH agent (`SSH_AUTH_SOCK`, macOS and Linux for now). The passphrase is
  asked for only when the key file is encrypted and the passphrase is not saved.
- **Host keys.** DBrew keeps its own list (`ssh_hosts`: host, port, SHA-256 fingerprint) and does
  not read `~/.ssh/known_hosts`. An unknown key is never accepted silently: `open_connection`
  and `test_connection` answer `hostKeyNeeded`, the UI shows the fingerprint and the user decides.
  A key that differs from the trusted one gets a warning about interception. The key is stored
  only after a connection worked with it. At startup (Reconnect) nothing is asked, so such a
  connection stays closed.
- **Keepalive** every 30 seconds, so an idle tunnel survives NAT and firewall timeouts.

**D-034: Engines without a driver are listed as Coming Soon.** `EngineSpec.coming_soon` marks an
engine the UI shows but does not let you pick: a disabled card in the engine picker and a disabled
item in the New Connection menu, each with a Coming Soon badge, so users see what is planned.
`dbrew_drivers::connect` refuses such an engine before it opens a tunnel. Saved connections of
such an engine can still be edited. PostgreSQL, MySQL (D-044), MariaDB (D-046), SQLite (D-047) and Redis (D-056) are selectable today;
MariaDB is listed as its own engine (same fields as MySQL, port 3306). Oliver asked for this on 2026-12-17.

**D-035: Table data is text end to end.** Set with the table view on 2026-12-17.

- **Reading.** `Driver::table_page(table, TableQuery)` returns every value as the text the engine
  shows for it (PostgreSQL: `column::text`), plus the row's primary key values. The grid shows
  and edits text only: no checkboxes, no number parsing in the UI. A new engine type needs no UI
  work.
- **Writing.** `Driver::apply_changes(table, [RowChange])` binds the text and lets the engine cast
  it to the column's type (PostgreSQL: `$1::schema.type`), all in one transaction. A row is found
  by its whole primary key; when an update or delete matches no row, nothing is saved
  (`RowNotFound`). An insert sends only the values that are set, so defaults apply.
- **Empty means NULL** for every column that is not text; a text column keeps the empty string and
  has Set NULL in the cell menu. JSON is checked in the editor; everything else is the database's
  job, and its message is shown.
- **Editable** only when the relation is a table, has a primary key and the user may INSERT,
  UPDATE and DELETE. Otherwise the page says why (`ReadOnlyReason`) and the UI disables every edit
  action. A generated column and an identity that is `GENERATED ALWAYS` are read-only columns
  (`generated`); the database fills them.
- **Order.** Without a chosen sort a page is ordered by the primary key, so paging is stable.
- **Row count** is the engine's estimate (PostgreSQL: `pg_class.reltuples`), shown with `~`. An
  exact count is never run unasked: it can take minutes on a large table (on request: D-052).

**D-036: The row filter is raw SQL, checked and run read-only.** The filter bar takes what comes
after `WHERE`, because users know SQL and a filter builder is slower. The driver refuses a filter
that is more than one condition (a semicolon, a comment, unbalanced parentheses or quotes; the
check knows strings, quoted names and dollar quoting) and wraps the rest in parentheses. A page
is read in a read-only transaction, so even a filter that calls a function cannot write. The
filter input is Monaco with the generic `sql` language and the table's columns as completions, so
the UI knows no engine. Set on 2026-12-17.

**D-037: Preferences and open tabs live in the settings table.** `preferences` is one JSON value
(`restoreTabs`, `rowLimit`, `fontSize`); a missing field gets its default, so adding one needs no
migration. `tabs` holds the open table tabs (connection id, node id, title) and the active one.
With Restore Tabs off, startup opens no tabs. A tab whose connection is gone is dropped. The row
limit of a tab starts from the setting and is changed per tab without touching the setting. Set
on 2026-12-17.

**D-038: Grid interaction.** Oliver's spec of 2026-12-17.

- **Selecting.** A click on a column header selects the column; sorting is in the header's menu
  and the Sort button (several columns, numbered arrows). Rows are selected with the row number
  column (checkbox, tinted row); Duplicate and Delete act on those rows, not on a cell range.
- **Menus.** Cell: Copy, Paste, Set NULL, Filter by This Value. Header: sort, Copy Column Name,
  Copy Values, Pin, Hide. Row number: Copy, Duplicate, Delete or Restore. A right-click selects
  what it hits first.
- **Pending changes.** Edits, added and duplicated rows wait for Save (`Cmd/Ctrl+S`) and survive
  a reload, a new filter, sort or page. A duplicate goes right below the selection and leaves out
  generated columns and a primary key that has a default.
- **Delete Rows** asks with `ConfirmDeleteDialog` and deletes at once, not as a pending change.
  Rows that were never saved are just removed.
- **Columns and Sort** are popovers with Apply: nothing reloads until Apply. The primary key is
  pinned by default. Columns drag only up and down; Sort picks a column with a combobox.
- **Keys** have their own colors (`primary-key` gold, `foreign-key` teal), used wherever a key
  is shown. `TableColumn` says whether a column is part of a foreign key. Oliver asked for this
  on 2026-12-17.
- **Clipboard.** The grid handles copy, cut and paste itself (tab-separated text, NULL as empty),
  because Glide's own handling needs the canvas focused and breaks behind a menu.

**D-039: Query tabs run any SQL, each run in a session of its own.** Set with the first query
tab on 2026-12-18.

- **Tab kinds (refines D-037).** A saved tab has a `kind`: `table` (connection, node) or `query`
  (connection, SQL text, and the node of the table it was opened on, if any). The text is saved with the tab a moment after typing stops, so it comes
  back with Restore Tabs; there are no query files and no size limit. Migration 0006 gives the
  tabs saved before this their `kind`. Closing a query tab drops its text.
- **Nothing is refused.** `Driver::run_query(run_id, sql)` runs what the user wrote, one statement or
  several. The database user's permissions are the guard, as in any client; the question
  about a missing `WHERE` came later (D-060).
- **Run** takes the selection, or the statement under the cursor (`SqlEditor`), so a tab can hold
  many statements. A cursor outside every statement takes the nearest one: the one above it
  first, so an empty line under a statement runs that statement. Several statements in one run are one transaction unless they say otherwise
  (PostgreSQL's simple query protocol): one fails, none is kept.
- **A session per run.** PostgreSQL runs it on a connection of its own and closes it, so a
  `SET`, a role or an open transaction never reaches the app's own queries. SQL that leaves a
  transaction with changes open gets an error instead of a silent rollback: `BEGIN` and `COMMIT`
  go in one run.
- **Result** (`QueryResult`): text values like D-035, of the last statement that returned rows;
  the statements without rows add up to `rowsAffected`. At most 10,000 rows are kept
  (`truncated`); the rest are still read, because stopping would cancel the statement and undo
  what it changed. The grid is read-only and names columns by position, since a result may have
  two columns with one name. A run that returned no rows refreshes the schema tree.
- **Stop.** The UI names every run with an id. PostgreSQL keeps the server process of each
  unfinished run and `Driver::stop_query(run_id)` sends it `pg_cancel_backend` from a connection
  outside the pool, since runs can hold the whole pool. The run then fails with the server's
  message, which the UI titles "Query Stopped". Dropping the run on our side would not do: the
  server would finish the statement anyway.
- **Sample statements.** A query tab opened on a table or view shows a bar under the editor with
  SELECT \*, SELECT, INSERT, UPDATE and DELETE for it, built in the UI from the schema node ids
  (the names as the engine quotes them). A click appends the statement and puts the cursor on
  it; phpMyAdmin replaces the whole text, we keep what the user wrote. UPDATE and DELETE end in
  the primary key (`WHERE id = '[id]'`, every key column joined with `AND`), or in `WHERE false`
  for a table without one, so a sample run as it is changes nothing.
- **The editor** uses Monaco's generic `sql` language like the filter (D-036) and completes the
  tables and columns of the connection's schema tree, so the UI knows no engine. Settings > Line
  Numbers and Font Size apply to it.

**D-040: Development runs as a separate app, DBrew Dev.** `pnpm dev` merges
`src-tauri/tauri.dev.conf.json` (product name DBrew Dev, identifier `app.dbrew.dev`), so a dev
build has its own data folder and its own keychain service, and never touches the connections and
passwords of the installed DBrew. The keychain service is the app identifier, read at startup.
Set by Oliver on 2026-12-18, before the MCP server, which follows the same split.

**D-041: The MCP server runs inside the app, over HTTP on this machine (supersedes D-011).**
Approved by Oliver on 2026-12-18.

- **Transport.** While DBrew runs it serves MCP as Streamable HTTP on `127.0.0.1`, path `/mcp`
  (crate `dbrew-mcp`, the official `rmcp` SDK on `axum`). No stdio subcommand: a second process
  would open its own database sessions and could not ask the user anything. The cost: AI clients
  reach DBrew only while the app is open.
- **Two flavors (D-040).** The installed app is `dbrew` on port 7480, a dev build `dbrew-dev` on
  7481 (`tauri::is_dev()`), each with its own token. Settings > MCP has the switch (on by default)
  and the port.
- **Token.** Every request carries `Authorization: Bearer <token>`: 32 random bytes, kept in the
  keychain (`mcp/token`). `settings` holds only its SHA-256 hash, so checking a request and
  starting the app never read the keychain, and a new token works at once. A request with a
  browser `Origin` or a foreign `Host` is refused, so a web page cannot call the server.
- **Tools.** `list_connections`, `describe_schema` (columns, types, primary and foreign keys),
  `query` and `execute`. A connection is named by its id. Results are text: rows as JSON with
  every value as text, 100 rows by default and 1,000 at most, a value cut at 2,000 characters,
  with a note when something was cut. A statement is stopped after 60 seconds.
- **AI access per connection.** `connections.ai_access` is none, schema, read (the default) or
  write, set in the connection form and in Settings > MCP. A tool that needs more is refused with
  a message that says what to change.
- **Read-only by the database.** `query` does not parse SQL. `Driver::run_read_only` takes a
  session of its own, starts `BEGIN READ ONLY` and accepts one statement: the parse step of the
  extended protocol refuses several, so `COMMIT; DELETE ...` cannot leave the transaction. What the
  database user may do still applies, also to side effects a read-only transaction allows.
- **Writes.** `execute` needs write access and runs like a query tab (D-039). On a Production
  connection it always waits for the user: DBrew comes to the front with a dialog that shows the
  client, the connection and the SQL. No answer in 5 minutes counts as Deny.
- **Sessions.** A tool uses the session the app has open, or the server opens and keeps its own.
  It opens only what needs no question: a secret that is not saved or an SSH server key that is not
  trusted yet means "open the connection in DBrew first". Secrets never reach a tool result.
- **Activity.** Every call (client, connection, tool, statement, outcome, duration) goes to
  `mcp_log`, the newest 1,000 are kept, and Settings > MCP shows the latest 200.

**D-042: Updates from GitHub Releases (was D-P09).** Approved by Oliver on 2026-12-18.

- **Where.** Every version is a GitHub Release of `0l1v3rr/dbrew`, built by `release.yml` (D-018).
  The repo must be public: the app downloads release files without a login.
- **How.** The Tauri updater plugin reads
  `https://github.com/0l1v3rr/dbrew/releases/latest/download/latest.json`, which `tauri-action`
  writes. Drafts are not "latest", so users see a version only once it is published.
- **Signing.** Updates are signed with our own minisign key (`pnpm tauri signer generate`). The
  public key is in `tauri.conf.json`, the private key only in the GitHub secret
  `TAURI_SIGNING_PRIVATE_KEY` and in Oliver's password manager. Losing it means installed apps can
  never update again. `createUpdaterArtifacts` is set only by `tauri.release.conf.json` in the
  workflow, so a local `pnpm build` needs no key.
- **In the app.** At startup, unless Settings > Check for Updates is off, a toast offers the new
  version; Update downloads it, installs it and restarts. Settings > About and a button at the
  bottom right of the sidebar check when asked. That button turns into Update once a check found a
  version, so closing the toast does not lose it (`update-store.ts`, 2027-01-01).
  Dev and browser builds never check. This is the only request DBrew makes on its own (D-013).
- **No OS code signing yet.** No Apple Developer ID and no Windows certificate for now: macOS
  Gatekeeper and Windows SmartScreen warn on the first start, and the README says how to get past
  them. Signing comes when the app has users who need it.
- **User data survives.** The store and the keychain live outside the app bundle, so an update
  only replaces the app. The rules that keep it that way are in
  [architecture.md](architecture.md#user-data-across-updates).

**D-043: Local log file and Copy Diagnostics (from D-P10).** Approved by Oliver on 2026-12-18.

- `tauri-plugin-log` writes `dbrew.log` in the OS log folder, at most 512 KB, with two old files
  kept. Uncaught UI errors, panics and failed update checks go there too.
- The log holds warnings and errors, plus DBrew's own info lines. It never holds queries, data,
  connection details or secrets: `sqlx`, which logs statements, is off, and new log lines must
  follow the same rule.
- Settings > About > Copy Diagnostics copies the version, the OS and the last 200 log lines for a
  bug report. Nothing is sent anywhere.

**D-044: The MySQL driver follows the PostgreSQL one, with MySQL's own rules.** Set with the
MySQL driver on 2026-12-19. D-035, D-036 and D-039 apply; where MySQL differs:

- **Databases are the schemas.** With a database in the connection, the tree shows only that
  one; without, every database the user sees except the server's own (`mysql`, `sys`,
  `information_schema`, `performance_schema`). Node ids always quote with backticks
  (`` `shop`.`orders` ``), so they work as SQL whatever the name. Functions and procedures share the
  Functions folder; their ids say which one they are, since one of each may have the same name.
- **Text end to end (D-035).** A page reads `CAST(column AS CHAR)`, binary data as hex
  (`0xCAFE`), `BIT` as binary digits and geometry as WKT, and writes them back through `UNHEX`,
  `CONV` and `ST_GeomFromText`, so every value survives an edit. Integer keys are compared as
  integers, not as the floating point numbers MySQL compares text and numbers as. The page query is
  prepared (the page is bound), so the server takes one statement only. Editable needs INSERT,
  UPDATE and DELETE, asked by explaining each statement (that needs the statement's privileges and
  runs nothing), and a server without `read_only`. The row count is `TABLE_ROWS`, read with
  `information_schema_stats_expiry = 0` so it is not a day old.
- **Filter (D-036)** knows backticks, `#` comments and backslash escapes in strings.
- **Runs (D-039).** Several statements are not one transaction: MySQL commits each one on its own
  and DDL commits anything open, as in every MySQL client. SQL that leaves a transaction open is
  refused (MySQL tells by refusing to change the characteristics of a transaction in progress).
  Stop sends `KILL QUERY`. A read-only run (MCP) makes the session and its transaction read only
  and runs one statement; a trailing semicolon is fine.
- **sqlx defaults that a client must not have** are off: `PIPES_AS_CONCAT` (`||` is OR) and the
  UTC session time zone. `found_rows` stays on, so an update counts the rows it matched.

**D-045: The ER diagram is drawn on one canvas, without a diagram library.** Set with the
diagram tab on 2026-12-19, after Oliver asked for no additional UI libraries.

- **One renderer.** `paint-diagram.ts` draws a scene on a 2D canvas context. The screen and Save
  Image use the same code, so the image is the whole diagram at up to 2x, exactly as it looks,
  and there is no DOM-to-image step. Tooltip, menus and toolbar are normal DOM on top. Layout,
  geometry, hit testing and viewport math are pure modules with tests; the canvas is checked in
  the running app, like the data grid.
- **Relations come from the driver.** `Driver::foreign_keys` now also says whether the key's
  columns are unique and whether they take NULL. That gives the line ends: crow's foot (many) or
  one bar (unique) on the child, two bars (exactly one) or bar and circle (zero or one) on the
  parent. The UI never works this out per engine (D-020). `Driver::table_details` gives the rest
  the diagram shows: which columns take NULL, are unique on their own (a unique index on that
  column alone, not a partial one) or lead an index, and the row estimate from the statistics.
- **The layout belongs to the tab (refines D-037).** A saved tab has a third kind, `diagram`
  (connection, hidden tables, Keys Only, positions of the tables the user moved). One diagram per
  connection. Tables that were never moved are laid out automatically (referenced tables left,
  referencing ones right); Auto Layout forgets the moved positions. The view (pan and zoom) is
  not saved: a diagram opens fitted to the screen, or at 85% when fitting would make it smaller.
- **Tables only.** Views have no keys and are left out.

**D-046: MariaDB uses the MySQL driver.** Set with MariaDB connections on 2026-12-21. MariaDB
speaks the MySQL protocol and has the same catalog, so `mysql.rs` serves both engines and D-044
applies. A `Flavor` (MySQL or MariaDB), chosen in the driver factory, holds what differs: the
name in the server version and the error messages, and `information_schema_stats_expiry`, which
only MySQL has (MariaDB does not cache `TABLE_ROWS`). Catalog queries that differ are written to
work on both:

- A `SYSTEM VERSIONED` table is a table; a `SEQUENCE` is left out of the tree, as PostgreSQL
  leaves out its sequences. Only `VIEW` and `SYSTEM VIEW` are views.
- MariaDB's `JSON` is an alias of `LONGTEXT`, so a JSON column is text (no JSON check in the
  editor). `UUID` and `INET6` are read and written as their text, like any other type.
- A stopped `SLEEP` fails with "Query execution was interrupted" on MariaDB; MySQL returns 1.

**D-047: The SQLite driver follows the PostgreSQL one, with SQLite's own rules.** Set with SQLite
connections on 2026-12-21. D-035, D-036 and D-039 apply; where SQLite differs:

- **The file must exist.** A missing file is reported and never created, so a typo cannot make an
  empty database. A file that is not a database fails when connecting, not at the first query.
  `~/` is the home folder, as for SSH key files.
- **One schema.** The tree shows `main` with the tables (virtual tables too) and a Views folder.
  SQLite's own tables (`sqlite_sequence`) and the shadow tables of a virtual table are left out,
  and so are the hidden columns of a virtual table. Attached databases belong to the run that
  attaches them. Node ids quote with double quotes (`"main"."orders"`). The catalog comes from
  the `pragma_*` table functions; the rowid (`INTEGER PRIMARY KEY`) counts as a unique index, and
  a primary key column of an ordinary table takes NULL unless it is the rowid, as in SQLite.
- **Text end to end (D-035).** Every value has its own storage class whatever the column
  declares, so values are turned into text in Rust, not with `CAST`: integers and text as they
  are, real numbers in the shortest form that reads back the same (SQLite's own text keeps 15
  digits), binary data and text that is not UTF-8 as hex. A column declared as BLOB is written
  back through `unhex`; any other column takes the text, and its type affinity turns it into a
  number. Known limits: binary data in a column not declared BLOB is written back as text, text
  in a BLOB column must be edited as hex, and `Inf` is written back as text.
- **Foreign keys are enforced** (sqlx's default, unlike the `sqlite3` shell), so an edit cannot
  break them. Changes run in `BEGIN IMMEDIATE`, which takes the write lock at once. A file the OS
  does not let us write fails on save with SQLite's message.
- **No row estimate.** SQLite keeps no row count and counting scans the table, so pages and the
  diagram show none.
- **Runs (D-039).** Every run gets its own connection, closed afterwards, which also drops what it
  attached or set with `PRAGMA`. SQL that leaves a transaction open is refused (a second `BEGIN`
  fails). Stop sets a flag that a progress handler checks every 1,000 steps of SQLite's virtual
  machine; the run then fails with "interrupted". A read-only run (MCP) opens the file read-only
  with `query_only` on: that also stops `ATTACH` from creating a file and `VACUUM INTO` from
  writing a copy (it may leave an empty file behind).

**D-048: An AI client sets up projects and connections, the user saves the connections (extends
D-041, refines D-027).** Approved by Oliver on 2026-12-24.

- **Projects** are created and changed at once: they hold nothing sensitive, and the sidebar shows
  them immediately. `create_project` refuses a name another project has (letter case ignored) and
  answers with the id of that project; `list_projects` is there to look first.
- **Icons.** `icon` is the full path of an image file on this machine, `website` or `none`. A site
  is contacted only when the client passes `website`, the counterpart of the From Website button.
  An icon that cannot be loaded fails the call, so no half-made project is left. The image itself
  never goes back to the client.
- **Connections** are never saved by the tool. `create_connection` and `update_connection` check
  the values, then open the connection form filled in, and the user saves or closes it. For an
  edit the form lists every changed field with its old and new value, because a new host would get
  the saved password.
- **Not for the AI:** there is no field for a password, and one passed as a setting is refused.
  Its own access and the engine cannot be set; the form shows AI Access (read by default) and the
  user decides.
- **Clearing a field** is the word `none`, not `null`: some clients send `null` for everything they
  leave out.
- **Waiting.** The tool waits 5 minutes, in a task of its own, because some clients stop a call
  after a minute. A form that is open stays open and can still be saved. A form of the user's own
  comes first; drafts wait their turn.
- **No delete tools.** Deleting stays in the app.

**D-049: The app window draws the diagrams AI clients ask for (extends D-041 and D-045).**
Approved by Oliver on 2026-12-24.

- **One renderer.** `get_diagram` reads the schema in Rust and hands it to the UI, which draws it
  with the code of Save Image and answers with the PNG. A second renderer in Rust would drift from
  the diagram tab. Nothing opens and the window does not come to the front. The UI has 30 seconds.
- **Access.** Schema, like `describe_schema`: a diagram shows no data.
- **Layout.** A drawing of all tables uses the layout, hidden tables and mode of the user's diagram
  tab when there is one, and says how many tables are hidden. A drawing of some tables is laid out
  on its own.
- **Two images.** The client gets one of at most 2,000 px a side, because clients shrink or refuse
  larger ones. The full size goes to `diagrams/` in the app data folder, and the answer has its
  path: many clients show an image to the AI but not to the user. The newest 20 are kept.

**D-050: The Structure tab reads the catalog and changes it only through SQL the user has read.**
Set with the structure tab on 2026-12-24, after Oliver asked for a page like DBeaver's schema
view and phpMyAdmin's table structure, with truncate and drop.

- **One tab per connection (refines D-037).** A saved tab has a fourth kind, `structure`
  (connection, schema, table). It lists one schema and steps into a table; a select switches the
  schema. Structure on a schema or a table in the sidebar opens that tab at that place.
- **Two reads, engine-neutral (D-020).** `Driver::schema_structure` gives the relations of a
  schema: row estimate, data and index size in bytes, comment and `properties`, a list of label
  and value pairs for what only one engine has (owner, tablespace, engine, collation), so the UI
  shows any engine without knowing it. `Driver::table_structure` gives columns (type, nullable,
  default, extra, comment, key), indexes and foreign keys with their rules. SQLite has no sizes
  and no row counts (D-047): reading them would scan the file.
- **Changes are SQL the user reads first.** `Driver::structure_sql(StructureChange)` writes the
  statements for Drop, Truncate and Drop Columns and runs nothing. The dialog shows them, and
  `run_query` (D-039) runs exactly that text. A relation is looked up in the catalog by the id
  the UI sent and its name is quoted from the catalog, so an id never becomes SQL. PostgreSQL
  and MySQL drop several tables in one statement, so tables that point to each other go together;
  PostgreSQL also truncates several at once. On PostgreSQL the statements are one transaction, on
  MySQL and SQLite each one stands alone, as in any client.
- **The SQL word.** The action is called Truncate everywhere. SQLite has no `TRUNCATE`, so there
  it is `DELETE FROM`, which the dialog shows.
- **CASCADE** is offered only where it does something: PostgreSQL (`StructureSupport.cascade`).
- **Permissions are a hint, the database decides.** PostgreSQL asks exactly: the owner of a
  relation or of its schema may drop it, the owner may drop columns, `TRUNCATE` is a privilege,
  and a server in recovery or read-only allows nothing. MySQL and MariaDB have no function to
  ask, so the driver reads the account's own grants (`information_schema`, DROP and ALTER, on
  everything, the schema or the table) and `@@read_only`; privileges that come through a role
  are not in there, so an account that has roles counts as allowed. SQLite allows changes when
  the OS lets us write the file. What is not allowed is disabled; whatever runs can still be
  refused, and the database's message is shown.
- **Confirmation** follows the delete pattern of [design.md](design.md): type the name of the
  one thing, or the connection name for several.
- **Left out for now:** see Structure extras in [ideas.md](ideas.md).

**D-051: Tables are built with forms that show their SQL (extends D-050).** Set on 2026-12-24,
after Oliver asked to create and change tables, columns, indexes and foreign keys.

- **Same path.** A form is a `StructureChange` like a drop: the driver writes the SQL, the form
  shows it while the user types, and `run_query` runs that text. A form needs no name typed to
  confirm; dropping an index or a foreign key does. A form that failed stays open.
- **Types and defaults are SQL**, typed freely with common types suggested (`StructureSupport.types`):
  a list per engine would never be complete. The driver refuses a semicolon, a comment and an
  open quote or parenthesis in them, so a value cannot run into the next statement. Names are
  always quoted. `ColumnStructure.default` is SQL on every engine, so it can go back as it came.
- **What the engine can do is data** (`StructureSupport`): cascade, restart identity, comments, auto
  increment, and `alter`, which SQLite does not have. We do not rebuild SQLite tables behind the
  user's back; a column is added, renamed and dropped, nothing else.
- **An edit touches only what changed.** PostgreSQL gets one action per difference. A new type
  converts with `USING column::type`, but not for text and bit types: a cast to `varchar(5)`
  cuts values off silently, while the plain change fails. MySQL and MariaDB write a column anew
  with `MODIFY`, which drops whatever it does not repeat, so the driver adds what the form does
  not show (AUTO_INCREMENT, ON UPDATE, INVISIBLE, a collation that differs from the table's, SRID,
  MariaDB's column check); a rename alone uses `RENAME COLUMN`. A test edits every kind of column
  there and back and compares `SHOW CREATE TABLE`.
- **Generated columns** can only be renamed.
- **Checks** are listed as the engine writes them. SQLite keeps them only in the `CREATE TABLE`
  text, so the driver reads them out of it and they cannot be dropped, like a MariaDB check that
  belongs to a column and a PostgreSQL one that comes from a parent table.

**D-052: Exact row counts, only when asked (refines D-035).** Set on 2026-12-24, after Oliver asked
for them. Opening the Information section of a table counts as asking: it is the one place that
counts by itself, once, and again after a reload. A count that failed or was stopped is not retried.

- `Driver::count_rows(run_id, table, filter)` runs `SELECT count(*)` as a read-only run (D-041),
  checks the filter like a page does (D-036), and `stop_query` stops it. Every engine shares it.
- The estimate stays the default and keeps its `~`. The button next to it counts: in the table's bottom
  bar with the filter of the tab, in the Structure tab the whole table or view. The count is
  forgotten on reload, save and delete, because it may no longer be true, and a count that still
  runs is stopped then and when the tab closes.

**D-053: The Structure tab has sections, and its tables look like the data grid (refines D-050).**
Set on 2026-12-24, after Oliver found the table page unpolished and crowded and asked for
functions, triggers and enum values.

- **One look for tables of data.** The data grid's look wins: `StructureTable` is a plain HTML
  table with the grid's tinted header, column lines, mono values, row height and row numbers that
  turn into checkboxes. It is not the grid itself, which draws on a canvas and has no buttons,
  links or badges in its cells.
- **Sections instead of stacked cards.** One thing at a time over the full width, with counts in
  the section tabs, so nothing has to be opened to see that it is empty. Columns that would be
  empty from top to bottom (Default, Extra, Comment, the sizes on SQLite) are left out. The open
  section of a schema is saved with the tab, the one of a table is not.
- **`Driver::schema_objects`** gives routines, triggers and enum types with their source, read
  apart from the tables, so a slow or refused catalog query leaves those alone. A list the engine
  has nothing like is `None`, and its section is not shown. PostgreSQL writes the sources itself
  (`pg_get_functiondef`, `pg_get_triggerdef`), and a trigger comes with the function it runs.
  SQLite keeps the text of a trigger; when it runs is read from that text. MySQL has bodies and
  the parts of the head, which the driver puts together: `SHOW CREATE` takes a query for each.
- **Read only.** Changing code belongs in a query tab.
- **Enum values** are `ColumnStructure.values`, from `pg_enum` or the type MySQL writes out.

**D-054: Create Database creates, and the app adds the connection (extends D-031, D-048, D-051).**
Set on 2026-12-25, after Oliver asked for it with encoding, collation and an MCP tool.

- **It only creates.** The action, the dialog and the tool say "create a new, empty database" and
  point to New Connection for one that exists. There is no `IF NOT EXISTS`: a name that is taken
  fails with the database's message.
- **On the connection's menu,** not in the Structure tab: it is about the server. Any open
  connection to the server will do. Engines say `creates_databases` in their spec.
- **A connection comes with it,** because a PostgreSQL connection sees one database. It is a copy
  of the one it was created from, right below it: same login, SSH, project, environment, AI
  access, and the saved secrets, copied inside Rust and never sent to the UI. A MySQL or MariaDB
  connection without a database lists the new one itself (`shows_every_database`).
- **Encoding and collation** come from the server's catalog; left alone, nothing is written and the
  server decides. PostgreSQL copies `template0` as soon as one is picked, because `template1` takes
  no other, so extensions added to `template1` are then missing. The collation sets `LC_COLLATE`
  and `LC_CTYPE` of the libc provider; ICU locales are not offered.
- **MCP.** `create_database` needs write access and, on production, approval of the SQL. It adds
  the connection without the form of D-048: the host, login and AI access are ones the user
  already gave, so there is nothing to check or type.
- **Left out:** SQLite (a file, see [ideas.md](ideas.md)), owner and template, drop and rename.

**D-055: Users and permissions, for engines that have them (extends D-050).** Set on 2026-12-26,
after Oliver asked for users, permissions and grants on a table. It narrows a non-goal: users and
permissions are in, backups may come, server monitoring stays out.

- **Same path.** A change is `StructureChange::Access`: the driver writes the SQL, a dialog shows it
  and `run_query` runs it. Users, schemas and tables are looked up in the catalog and privileges in
  a fixed list, so nothing the UI sends becomes SQL. `manages_users` in the spec shows the feature.
- **The one exception is a password.** The SQL on screen has it masked. `run_password_change` gets
  the change and the SQL the user read, writes the masked SQL again and refuses when it differs,
  then runs the one with the password. `NewPassword` prints as its mask. The server gets the
  password inside the statement, as from any client, so its own statement log can have it.
- **One grid, two views.** `Driver::table_access` has a row for every user, `user_access` one for
  the server or database, the schema and each table. Both are an `AccessGrid`, so there is one
  component.
- **A cell says where a permission comes from.** `sql/access.rs` works it out for every engine from
  all grants and roles: `granted` is what a plain revoke on this place takes away, `via` is
  everything else. Without that, unticking a box would change nothing and not say so.
- **PostgreSQL.** A revoke silently leaves what someone else granted: such a grant is `via`, and a
  role given by another grantor is revoked with `GRANTED BY`. Built-in roles such as
  `pg_read_all_data` are in no access list, so their permissions are added by hand. Several tables
  with the same change are one statement.
- **MySQL and MariaDB.** A schema grant names a pattern: a new one escapes `_` and `%`, a revoke uses
  the spelling that is there. A role counts only when it is a default one, so `SET DEFAULT ROLE`
  follows the grant (MariaDB takes one). In MariaDB only an admin of a role may give it. Listing
  users needs SELECT on the `mysql` database; without it the tab says so.
- **No MCP tool.** An AI should not hand out permissions with a tool of its own. `execute` can run
  `GRANT` like any SQL, with its access check and approval on production.
- **Left out:** column permissions, row security, functions and sequences, giving the grant option,
  MySQL's partial revokes and password expiry; see Users extras in [ideas.md](ideas.md).

**D-056: Redis has keys, not tables (extends D-020 and D-031).** Approved by Oliver on 2026-12-31, for
browsing; commands and editing get their own decisions. The plan is in [roadmap.md](roadmap.md#next-redis).

- **Two traits next to `Driver`.** `Driver` keeps what every engine has: `server_version`, `schema`
  and `close`. What needs tables or SQL moves to `SqlDriver`, and `KeyDriver` has the keys.
  `Driver::sql()` and `Driver::keys()` give the one an engine has, or an error that says it has
  none. So Redis needs no 16 methods that only fail, `Tunneled` forwards five methods instead of
  all of them, and the MCP tools refuse a Redis connection with a clear message. Neither accessor has
  a default, so the compiler finds a wrapper that forgets one. `EngineSpec.language` (D-058)
  hides View Diagram and Structure; the UI still never asks for an engine by name.
- **`KeyDriver` has two methods.** `key_page(filter, kind, cursor)` lists keys, `key_value(key,
cursor)` reads one: its type, TTL, size and one page of its content.
- **Only `SCAN`, never `KEYS`,** which blocks the server. A page goes on until it has about 1,000
  keys or has used up its time, so a rare pattern in a large database gives a short page and Load
  More, not a frozen tab. The cursor crosses IPC as text (it is 64-bit), and because `SCAN` may
  return a key twice, the driver and the UI drop repeats.
- **Keys live in a tab, not in the sidebar.** The sidebar loads its whole tree on connect, and a
  Redis can have millions of keys. It shows one node for the database with its key count, which
  opens the Keys tab: on the left the loaded keys grouped by `:`, with a filter for the name and
  the type, on the right the selected key. Grouping happens in the UI, over what is loaded. A
  filter without a wildcard is a part of the name; the driver makes the pattern of it.
- **Names and values are bytes.** In a name, what is not UTF-8 is written as `\xff` and a backslash as
  `\\`, so it stays readable and always leads back to the same key. A value is shown as it is
  (D-035: text), and written like a name only when it is not UTF-8.
- **Content by type.** Strings and JSON are text in the code viewer (the server formats a JSON
  document, because parsing it in the app would round large numbers); lists, sets, hashes, sorted
  sets and streams are rows in the read-only data grid, one page at a time. A string shows its
  first 1 MiB, and a stream starts with its newest entry. Any other type (time series, Bloom filter, vector set) shows type, TTL and size,
  and says that DBrew cannot show its content.
- **Read only by construction.** The driver sends a fixed list of read commands, with names and
  patterns as arguments. It works for a user with only `+@read +@connection`: the version comes
  from `HELLO`, because `INFO` and `CONFIG` are refused there.
- **Library.** `redis` 1.8 (2.0 is a release candidate). Reconnecting is ours (D-057).
- TLS is D-057. Left out: Cluster and Sentinel, consumer groups; see Redis extras in [ideas.md](ideas.md).

**D-057: TLS for Redis, verified unless the user says otherwise (extends D-030, D-033 and D-056).**
Approved by Oliver on 2026-12-31.

- **A TLS toggle in the spec,** off by default. Redis has a port for TLS or one without, and no way
  to ask which, so there is no "prefer" as in PostgreSQL. When the setting looks wrong, the error
  says to turn it on or off.
- **Verify Certificate, on by default,** checks the certificate against the trusted certificates of
  the system (`rustls-native-certs`) and the host name. A connection saved without the field is
  verified. The switch exists because the first real server had an expired certificate: without
  it such a server cannot be reached at all. A CA file or a client certificate can become fields
  when someone needs them.
- **The host name always goes to the server (SNI),** also without verification: a proxy such as
  Traefik finds the right Redis by it. The `redis` crate leaves it out then, so `redis/tls.rs` does
  the handshake with `tokio-rustls` and gives the crate the open stream.
- **Through an SSH tunnel** the driver connects to a local port, but names and checks the real host.
- **Reconnecting is ours,** because the crate's `ConnectionManager` opens its own streams. Before it
  is used, the connection answers a `PING` within 3 seconds or is opened again. That costs one round
  trip, and the first click after a dropped connection works instead of failing.
- **Errors say what to change:** the server is out of reach, it has no TLS, something other than
  Redis answered (a proxy that wants TLS), or what is wrong with the certificate.

**D-058: Redis commands in the query tab and through MCP (extends D-039, D-041 and D-056).** Set on
2026-12-31, after Oliver asked for it.

- **The same path as SQL.** `run_query`, `run_read_only` and `stop_query` move from `SqlDriver` to
  `Driver`: every engine runs what the user writes in its own language. So Redis gets the query
  tab, Stop, the MCP tools `query` and `execute`, the approval on production and the activity log
  without a second version of any of them. `EngineSpec.language` (`sql` or `redis`) replaces
  `speaks_sql`: the editor, the first text of a tab and the menus follow it.
- **One command per line,** quoted as in `redis-cli`, `#` starts a comment line. A quoted text may go
  over several lines. Several commands of one run share a connection, so `MULTI` works, and the
  result is the last reply. Redis has no rollback: when one fails, the error says which, and that
  the ones before it did run.
- **A connection per run,** as in D-039, so `SELECT` or `AUTH` does not reach the next run. There is
  no time limit; Stop closes the connection, which ends a command that waits (`BLPOP`). A command
  that computes goes on in the server: Redis cannot be told to stop it.
- **Replies are rows.** RESP3 tells maps, lists and numbers apart: a map is Field and Value, lists of
  one length are a table, a list is one column, anything deeper is JSON. A single text of several
  lines (`INFO`) shows in the code viewer instead of the grid.
- **Only endless commands are refused** in the query tab: `MONITOR`, `SUBSCRIBE` and the like.
- **Read-only is what the server says.** Redis has no read-only session, so `run_read_only` asks
  `COMMAND INFO` for the command (and its subcommand) and runs it only with the flag `readonly`,
  which is what a replica goes by. No list of ours can miss a new or a module command. Commands
  in the categories `@dangerous` and `@scripting` are refused as well: `KEYS` or an endless
  `EVAL_RO` would hold up the server for everybody, and nothing could stop it. `INFO` is the one
  exception that is allowed. `CONFIG`, `CLIENT` and `ACL` do not count as reading, which also keeps
  passwords and addresses from an AI with read access.
- **MCP has no new tools.** `sql` takes Redis commands, and `describe_schema` answers with the number
  of keys and how to read them.
- **Left out:** completion of commands and key names, commands without a reply in the tab, warnings
  before `FLUSHALL`; see Redis extras in [ideas.md](ideas.md).

**D-059: Editing keys: the commands first, and only on what the user saw (extends D-050, D-056 and
D-058).** Set on 2026-12-31, after Oliver asked for it.

- **A change is a `KeyChange`,** like a `StructureChange`: the driver writes the commands
  (`key_change_commands`), a dialog shows them, and `change_key` runs them. It writes them again and
  refuses when they are not the ones that were shown.
- **Edits wait.** Cells and texts are edited in place, stay while the user looks at another key, and
  end in Review, which shows the commands. New Key, Rename, Set Expiry and Delete are dialogs;
  Delete asks to type `delete`, not the name: key names are often far too long, and the command shows the key. On production every one of them says so.
- **Nothing is overwritten unseen.** An edit carries what the user saw. The driver watches the key
  (`WATCH`), compares, and runs everything in one `MULTI`: when the key has changed, nothing runs.
  That matters most for lists, whose entries have only a place: an `LPUSH` by a program would
  make the edit hit another entry. New fields, members and names must not exist yet.
- **All commands run together, but Redis does not undo.** One that fails at `EXEC` leaves the others
  done, and the message says so. The comparison before it makes that unlikely.
- **An expiry survives.** `SET` gets `KEEPTTL`. `JSON.SET` and `HSET` forget the expiry of the key and of
  the field, so the same change sets it again.
- **List entries are removed by a marker:** Redis removes by value only, so the entries to delete
  first get the value `dbrew:removed`, then `LREM` takes them out.
- **What is not text is not edited.** `\xff` on screen can be a byte or four characters: the driver
  finds out which one the key has, deletes and renames it, and refuses to edit its value. A text over
  1 MiB is read only too.
- **One form dialog.** `ChangeFormDialog`, `ChangePreview` and `useChangePreview` come out of the
  Structure tab and serve both.
- **Left out:** adding to a stream (the command tab does it), the expiry of a single hash field,
  deleting a group of keys, and disabling what the user may not do: the server's message says it.

**D-060: Safe writes: see the SQL, and a question where a mistake is expensive (extends D-035, D-038
and D-039).** Approved by Oliver on 2027-01-01.

- **A missing WHERE asks first,** in every query tab and not only on production: an empty line ends a
  statement (D-039), so a `WHERE` after one is left behind without anybody noticing.
  `Driver::unfiltered_writes(text)` finds each `UPDATE` and `DELETE` that has no `WHERE` of its own,
  also in a `WITH`, with the scanner of the filter check (D-036), which knows the strings and comments
  of the engine. It is a question and no protection: what the scan cannot read, a `DO` block or an
  `EXPLAIN ANALYZE` is not caught, and `DROP` and `TRUNCATE` say what they do. When the check itself
  fails, nothing runs.
- **Table edits show their SQL.** `SqlDriver::changes_sql` comes out of the same builder as
  `apply_changes`, with literals in place of the placeholders. Unlike D-050, Save does not run the
  text that was shown: it binds the values, and an update or delete that does not hit exactly one
  row still undoes everything. A test per engine runs the shown SQL and compares the rows.
- **Production always asks.** Save and `Cmd/Ctrl+S` open the SQL with Save on Production; elsewhere
  Save saves at once and Review SQL is there for who wants it. Delete Rows shows its SQL
  everywhere. There is no setting to turn it off.
- **Left out:** a question before every write in a query tab on production. The MCP server has its own
  approval (D-041).

**D-061: Cell editors by what a column takes, still text end to end (refines D-035 and D-038).** Set
on 2027-01-01, after Oliver asked for typed editors.

- **The driver lists the values.** `TableColumn.values` has the labels of an enum, or how the engine
  writes true and false (`true`/`false` on PostgreSQL, `1`/`0` on MySQL, MariaDB and SQLite). So the
  UI has one list editor and knows no engine. A MySQL `SET` takes several values and stays text. A
  value that is not in the list is still shown, and pasting one still works.
- **A date stays the text the engine wrote.** The calendar changes only the day, so microseconds and
  the zone survive, and "infinity" or a year 294276 can be typed. Times, intervals and years have
  no calendar. There is no Now button: it would have to know the time zone of the session.
- **JSON opens in a dialog,** not over the cell: a document needs room, and a click outside must not
  throw an edit away. It is never parsed and written again, which would change large numbers:
  `json-text.ts` moves only the spaces. What was one line is saved as one line.
- **Where they live.** List and calendar are popovers in the overlay of Glide (`provideEditor`), so
  typing, Enter, Tab and a click outside work like in a text cell.

**D-062: A foreign key opens its row in the tab of the other table.** Set on 2027-01-01, after
Oliver asked for it.

- **An arrow in the cell,** not a click on the value: a click selects and a double-click edits. The
  same action is in the cell menu. A NULL has no arrow.
- **The key is read on the click** (`table_structure`), so pages stay as fast as they were. A key of
  several columns needs all of them, and says which one is hidden.
- **The row is shown with the filter** of D-036, in the one tab a table has. There are no
  breadcrumbs: the tab it came from is still there. The filter is not saved with the tab.

## Proposed

**D-P06: Frontend state.** TanStack Query for anything loaded through IPC, Zustand only if shared
client state appears. No router until there are real pages; tabs are app state.

**D-P10: Remote crash reporting, later.** The local part is D-043. Any remote reporting (for
example Sentry) is opt-in, off by default, and must strip connection details, queries and data.
Fits D-013.
