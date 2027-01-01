# Research

What we looked at before building, so nobody has to redo it. Facts are dated; check them again
before relying on them.

## Similar Projects (2026-12)

| Project                                                 | Stack                | Notes                                                                                                                 |
| ------------------------------------------------------- | -------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [Tabularis](https://github.com/debba/tabularis)         | Tauri 2, Rust, React | Apache 2.0. PostgreSQL, MySQL, SQLite, plugin drivers over JSON-RPC, built-in MCP server. No Redis. Closest to DBrew. |
| [DBX](https://github.com/t8y2/dbx)                      | Tauri 2, Rust        | About 17 databases, separate MCP server. Several copies exist on GitHub.                                              |
| DBcooper ([gitee](https://gitee.com/LucasDot/dbcooper)) | Tauri 2, React       | PostgreSQL, MySQL, MariaDB, Redis, opt-in MCP server.                                                                 |
| [DataZen](https://github.com/flyxl/datazen)             | Tauri, Rust          | MIT. PostgreSQL, MySQL, SQLite, Redis, SSH tunnels. No MCP.                                                           |
| DbGate, Beekeeper Studio                                | Electron             | Open core: some features are paid.                                                                                    |
| Antares SQL                                             | Electron             | Free, MIT.                                                                                                            |
| DBeaver Community                                       | Java                 | What Oliver used before; feature-rich but heavy.                                                                      |

Takeaway: the idea is not unique, which is fine for a hobby project. DBrew's angle is a calmer UI
and MCP as a first-class feature.

## Data Grid Libraries (2026-12)

- **AG Grid:** cell range selection and clipboard copy and paste are in `ag-grid-enterprise`
  (paid). Ruled out.
- **Glide Data Grid:** MIT, canvas-based, editing and copy and paste. Candidate to prototype (D-015).
- Others worth a look if Glide fails: RevoGrid, TanStack Table (headless, more work).

### Glide Data Grid Notes (2026-12-16)

The prototype (D-015) is `components/data-grid/`, shown in the gallery with 100k rows.

- 6.0.3 lists React up to 18 as a peer, so pnpm warns; it works with React 19. The 6.0.4 alphas
  declare React 19 but need marked 16.
- 6.0.3 has no `portalElementRef`; the overlay editor needs a `div#portal`, which `DataGrid` adds
  to `body` once.
- Glide cannot parse `oklch()`. The theme hook paints each token into a 1x1 canvas to get `rgb()`,
  and blends see-through tokens (the dark border) onto the background first.
- Text is drawn on canvas, so the grid redraws once Inter and JetBrains Mono have loaded.
- `--font-mono` lives in `@theme inline`, so it is not a runtime CSS variable; `grid-theme.ts`
  names the fonts directly.
- Cmd+F search is off by default: `keybindings={{ search: true }}`.

Added with the table view (2026-12-17):

- **Clipboard.** Glide listens for `copy`, `cut` and `paste` on `window` and acts only while its
  canvas has focus; `emit("paste")` needs that too, so it does nothing from a context menu.
  `keybindings={{ copy: false, cut: false, paste: false }}` turns its listeners off; `DataGrid`
  has its own (`clipboard-text.ts`) and the menus use `navigator.clipboard`. Not checked in the
  desktop webview yet: WKWebView may show its own "Paste" bubble for `readText()`. If it does,
  the fix is `tauri-plugin-clipboard-manager` (a new dependency, ask first).
- **Blur.** The canvas has an integer CSS size and is drawn at `ceil(devicePixelRatio)`. When its
  parent starts at a fractional pixel (after dragging the sidebar: `left: 321.906`), the browser
  resamples the whole canvas and the text turns soft. `PixelSnap` shifts the grid to whole device
  pixels. Glide reads the pixel ratio only when it draws, so the theme hook also redraws when the
  ratio changes (another display, zoom).
- **Render strategy.** Glide picks `double-buffer` for Safari and `single-buffer` otherwise, and
  its Safari check does not match Tauri's WKWebView. `DataGrid` sets `double-buffer` for any
  WebKit without Chrome. Not measured in the desktop webview yet.
- **Header fonts.** A column with a `themeOverride` gets its header drawn in the font of the cells
  (`baseFontFull`). `drawHeader` sets the header font again before it draws.
- **Right-click.** Glide calls `onCellContextMenu` first and then selects the clicked cell, which
  would undo a row selection made in the callback; `DataGrid` re-applies it in a microtask. A
  right-click on a header selects nothing by itself.
- **Editors.** `provideEditor` gets the cell but not its position, so the editor reads the selected cell
  from a context. A typed key becomes the new text of the cell before the editor sees it. A click
  on an element with the class `click-outside-ignore` does not close the overlay: popovers in `body` need it.
- **Drawing.** `drawCell` may `save()`, clip and `restore()`: fonts and colors are set before it. Give the
  content less room that way, `rect` is one object that is used again for every cell.
- A menu closes with focus on the page body; `finalFocus` on the menu popup gives it back to the
  canvas, so the keyboard keeps working.

## Engine Logos (2026-12-16)

- The full-color logos come from [devicon](https://devicon.dev) 2.18.0 (`icons/<name>/<name>-original.svg`,
  MIT). The SVGs and devicon's license are copied into `apps/desktop/src/assets/engines/`; no
  npm dependency.
- Simple Icons (CC0) was tried first: one-color only, which looked flat.
- The MySQL dolphin (`#00618A`) almost disappears on the dark theme, so `mysql-dark.svg` uses
  `#4FA3D1`. The MariaDB seal (`#003545`, added 2026-12-17 from the same devicon release) does too,
  so `mariadb-dark.svg` uses `#4FA6BD`. The others read well on both themes.
- Vite inlines small SVG imports as data URLs, so tests cannot match on file names.

## Keychain and File Pickers (2026-12-16)

- `keyring` 4.2: the default `v1` feature gives `keyring::Entry` on the native stores (macOS
  Keychain, Windows Credential Manager, Secret Service through `zbus` on Linux, so no `libdbus`
  build dependency). `delete_credential` returns `Error::NoEntry` when nothing is stored.
- `tauri-plugin-dialog` 2.9: `open({ multiple: false, directory: false })` returns the path or
  `null` when canceled. Its default permission also allows save and message dialogs; we grant
  only `dialog:allow-open`.

## Drag and Drop (2026-12-16)

- Tauri 2 intercepts OS file drops while `dragDropEnabled` is on (the default), and then HTML5
  drag and drop does not work in the webview on Windows. Turning it off would lose file drops (for
  example SQLite files), so the sidebar uses a pointer-based library instead.
- `@dnd-kit/react` 0.5 (with `@dnd-kit/helpers`, `@dnd-kit/dom`, `@dnd-kit/abstract`): `useSortable`
  with `group` sorts across lists, `move()` from the helpers updates a `Record<group, id[]>` in
  `onDragOver`. Save a snapshot in `onDragStart` and restore it when the drag is canceled.
- The default pointer sensor starts a drag on press when a handle is set, which eats clicks. The
  sidebar configures a 5 px distance constraint so a click still opens the connection.

## SQL Editor (2026-12-16)

Monaco via `@monaco-editor/react` (D-023).

- `@monaco-editor/loader` defaults to the jsdelivr CDN. `components/sql-editor/monaco.ts` calls
  `loader.config({ monaco })` on import, so always import Monaco through that folder, never
  `@monaco-editor/react` directly.
- Since monaco-editor 0.56 the ESM entry points are `monaco-editor/editor`,
  `monaco-editor/features/register.all` and `monaco-editor/languages/...`; the old
  `esm/vs/editor/editor.api` paths are gone. The `Monaco` type from `@monaco-editor/react` resolves
  to `any`; use the namespace exported from `monaco.ts`.
- Monaco counts clicks itself (`MouseDownState.trySetCount` in `mouseHandler.js`): a second click
  more than 400 ms after the first, or on another column (the column changes in the middle of a
  character, so 1 or 2 px of movement is enough), is a single click again and selects no word.
  The browser still reports `detail: 2`, so `SqlEditor` selects the word itself on such a
  mouse-up. Reproduced in Chromium with Playwright (`mouse.down({ clickCount: 2 })` 2 px to the
  right, or 450 ms later). (2026-12-18)
- Workers come from Vite `?worker` imports; no Vite config change was needed.
- Size: about 4 MB main chunk (1 MB gzip), editor worker 341 KB, JSON worker 470 KB, 190 KB CSS.
- The built-in `vs` and `vs-dark` themes have explicit rules such as `string.sql` and
  `predefined.sql`, which beat a plain `string` rule. Our theme adds every syntax rule for the bare
  token and the `.sql` and `.redis` postfixes.
- Monaco has one global theme, built from the CSS tokens (hex via canvas), so all editors switch
  together.
- A one-line input (`SqlFilterInput`) is a normal editor with line numbers and scrollbars off,
  Enter bound to submit (unless the suggest widget is open) and pasted line
  breaks replaced by spaces. Completion providers are global per language, so each one answers
  only for its own model.
- `editor.addCommand` registers a global keybinding: with several editors, the last one wins and
  its handler runs whichever editor has focus. Use `editor.addAction` with `keybindings`, which
  is scoped to its editor (`editorId`).
- A completion list is cached while the word is typed; `incomplete: true` makes Monaco ask the
  provider again on every key, so the filter input can drop a suggestion that equals the typed
  word and Enter applies instead of accepting it.
- Monaco 0.58 types through the EditContext API, so browser automation that sets the value of a
  textarea does not work; send key presses.

## Connection Settings of 50 Databases (2026-12)

What about 50 databases need to connect, checked against vendor docs where unsure (D-030). Ports
are defaults.

| Group                     | Examples and transport                                                                                                                                                                                         | Auth                                                                        | Typical options                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Relational                | PostgreSQL 5432, MySQL and MariaDB 3306, SQL Server 1433 (or `host\instance`), Oracle 1521, Db2 50000, CockroachDB 26257, TiDB 4000, YugabyteDB 5433, SingleStore 3306, SAP HANA, Firebird 3050, Teradata 1025 | user and password; mTLS, Kerberos, IAM tokens (RDS, Azure, GCP), Entra ID   | database, schema, Oracle service name or SID, SQL Server instance |
| Hosted Postgres and MySQL | Supabase (pooler 5432 or 6543), Neon, PlanetScale, TimescaleDB, Redshift 5439                                                                                                                                  | user and password, Redshift IAM                                             | same as the base engine, TLS required                             |
| Warehouses                | Snowflake (account identifier, HTTPS), BigQuery (API), Databricks (host and HTTP path), ClickHouse 8123/9000, Trino 8080, Druid 8888                                                                           | key pair, SSO, OAuth, PAT, service-account JSON, ADC                        | warehouse, role, project, dataset, catalog, schema                |
| Embedded and files        | SQLite, DuckDB, H2, Access, CSV and Parquet: a file path or `:memory:`; libSQL/Turso and MotherDuck also a URL plus token                                                                                      | none, a file password or a token                                            | read-only                                                         |
| Document                  | MongoDB 27017 or `mongodb+srv://`, Couchbase, CouchDB 5984, Firestore, DynamoDB (region), Cosmos DB (endpoint or connection string)                                                                            | SCRAM, X.509, AWS IAM, account key, service account, access keys or profile | auth database, replica set, bucket, region, project               |
| Key-value                 | Redis and Valkey 6379, Memcached 11211, etcd 2379                                                                                                                                                              | none, password, ACL user and password, mTLS                                 | Redis database index, Sentinel or cluster                         |
| Wide column               | Cassandra and ScyllaDB 9042 (contact points), HBase (ZooKeeper 2181)                                                                                                                                           | user and password, Kerberos, Astra bundle plus token                        | keyspace, local datacenter                                        |
| Search                    | Elasticsearch and OpenSearch 9200, Solr 8983                                                                                                                                                                   | basic, API key, bearer token, AWS SigV4                                     | index, collection                                                 |
| Graph                     | Neo4j 7687 (`neo4j+s://`), ArangoDB 8529, Neptune 8182                                                                                                                                                         | basic, bearer, IAM                                                          | database, query language                                          |
| Time series               | InfluxDB 8086 (v2) or 8181 (v3), QuestDB 8812                                                                                                                                                                  | token, user and password                                                    | org and bucket, database                                          |

Takeaways for the form model:

- Endpoints: host and port cover about 70%; then a file path, a connection URL (the only form for
  `mongodb+srv://`, `libsql://`, `md:`), an HTTPS endpoint and cloud identifiers (account,
  project, region), which are plain fields. Some engines have several endpoints (MongoDB, Redis
  Sentinel, Turso file or remote).
- Auth is a discriminated union: 1 to 5 methods per engine, each with its own fields (user and
  password; token; key file plus passphrase; AWS profile or keys plus region; Kerberos; mTLS;
  browser SSO). Hence `auth_methods` with per-method fields.
- Recurring keys: database, schema, user; then catalog, keyspace, region, project, warehouse, role.
- TLS recurs as a mode ladder (PostgreSQL `sslmode` disable to verify-full, MySQL `ssl-mode`, SQL
  Server Encrypt) plus CA, client cert, key and passphrase. Cloud services force it. It becomes one
  shared building block, like SSH.
- Hard cases: fields that depend on a choice (Oracle SID or service name), a port that depends on
  TLS or protocol, host lists, free driver properties, secrets that are files (service-account
  JSON). SSH is useless for HTTPS-only and SRV endpoints. Providers like Supabase or Neon are
  presets of PostgreSQL, not engines.

## sqlx Notes (2026-12-17)

- sqlx 0.9 `query()` takes a `&'static str` (or `AssertSqlSafe`), so driver SQL lives in consts.
- `PoolOptions::connect_with` retries a refused connection until `acquire_timeout` and then
  reports only a timeout. Open one plain connection first to get the real error, then build the
  pool with `connect_lazy_with`.
- `PgConnectOptions::new()` reads `PG*` environment variables and `.pgpass`;
  `new_without_pgpass()` plus explicit host, port, user and database does not.
- TLS: the `tls-rustls-ring-webpki` feature needs no system OpenSSL. `PgSslMode::Prefer` uses TLS
  when the server offers it and does not verify the certificate.
- SQLite: a scalar subquery loses the JSON subtype, so `json_object('k', (SELECT json_group_array(...)))`
  stores a string. Wrap the subquery in `json(...)`.
- Running SQL as the user wrote it (2026-12-18): `raw_sql(...).fetch_many` uses the simple query
  protocol, so several statements work and every value arrives as text
  (`row.try_get_raw(i)?.as_str()`). It needs `futures-util` for `try_next`. Limits: a statement
  without rows gives no columns (prepare it afterwards to get them; `describe` is behind the
  `offline` feature), a type that is not built in is named `?` (look the oid up in `pg_type`),
  the command tag (`CREATE TABLE`) and the transaction status are not public, and there is no
  row limit or cancel: dropping the stream makes the next use of the connection read the rest.
- MySQL (2026-12-19): `MySqlConnectOptions::new()` turns on `PIPES_AS_CONCAT` and sets the session
  time zone to UTC; a client turns both off (`pipes_as_concat(false)`, `timezone(None)`).
  `found_rows` is on by default, so `rows_affected` of an update counts matched rows.
- SQLite (2026-12-21, sqlx 0.9.1, bundled SQLite 3.54): `SqliteConnectOptions::new()` sets only
  `foreign_keys = ON`, never the journal mode, and does not create a missing file. A value's
  `type_info()` is its storage class; a column's is its declared type, or `NULL` for an
  expression until a row arrives. `CAST(real AS TEXT)` keeps 15 digits. Stop works through
  `lock_handle().set_progress_handler`, before the run. `raw_sql` runs several statements. A
  read-only file (`read_only(true)`) still lets `VACUUM INTO` write a full copy elsewhere;
  `query_only` stops it.
  `query()` is always a prepared statement (one statement only), even without binds; `raw_sql()`
  is the text protocol with several statements. Binary values come back raw: read them with
  `try_get_unchecked::<Option<&[u8]>>`. A `_bin` collation sets the binary flag, so sqlx names a
  `utf8mb4_bin` VARCHAR `VARBINARY`; `<str as Type<MySql>>::compatible` tells text from binary.
  The transaction status is not public (`in_transaction` is `pub(crate)`).
- MySQL itself: EXPLAIN of a write fails in a read-only transaction even for a user who may
  write. `information_schema` caches `TABLE_ROWS` for a day (`information_schema_stats_expiry`),
  and InnoDB statistics of a table filled right after `CREATE` can stay 0 until `ANALYZE TABLE`.
- MariaDB 11.8 (2026-12-21) works with sqlx's MySQL driver unchanged. Differences from MySQL:
  no `information_schema_stats_expiry` (setting it fails), `TABLE_TYPE` can also be
  `SYSTEM VERSIONED` or `SEQUENCE`, `JSON` is `LONGTEXT` (`DATA_TYPE` and the query column type),
  `VERSION()` reads `11.8.10-MariaDB-ubu2404`, a killed `SLEEP` raises an error instead of
  returning 1, and error texts differ ("in 'WHERE'" instead of "in 'where clause'").

## russh Notes (2026-12-17)

- The default features pull in `aws-lc-rs`, which needs CMake and a C compiler. Turn the defaults
  off and list them with `ring` instead; sqlx already uses ring.
- `client::Handler::check_server_key` rejects every key by default. Returning an error of your
  own type from it is the simplest way to get the fingerprint out of a refused connection.
- `Handle::channel_open_direct_tcpip` plus `Channel::into_stream` and
  `tokio::io::copy_bidirectional` is a complete local port forward.
- `keys::load_secret_key(path, None)` fails with `Error::KeyIsEncrypted` for a key with a
  passphrase: that is how to know whether to ask for one. It does not expand `~`.
- RSA keys need `best_supported_rsa_hash()`; with `None` russh signs with SHA-1, which current
  servers refuse.
- OpenSSH 9.8+ punishes failed logins per source address (`PerSourcePenalties`): after a wrong
  password the next connections are dropped for a few seconds, which shows up as a bare
  "Disconnected". The test bastion turns it off.

## Redis Notes (2026-12-31)

Checked against Redis 8.12 in the test container and the docs of the `redis` crate.

- **Expiry:** `JSON.SET` on the whole document and `HSET` on a field drop the expiry; `SET` has
  `KEEPTTL`. `PEXPIRETIME` and `HPEXPIRETIME` give the moment to set again.
- **`MULTI`** runs the other commands even when one of them fails at `EXEC`.
- **TLS:** the crate's `insecure` mode turns SNI off, so a proxy that routes by name (Traefik
  `HostSNI`) cannot find the server. `MultiplexedConnection::new_with_config` takes any open stream.
  `SSL_CERT_FILE` replaces the trusted certificates of the system and is read by
  `rustls-native-certs`. A plain port does not answer a TLS handshake at all; a TLS port closes a
  plain connection, and Traefik answers it with HTTP.
- **Certificate errors:** webpki checks the dates before the issuer, so an expired certificate is
  reported as expired even when its authority is unknown too.
- **`ConnectionManager`** cannot use a stream of ours, and fails the first command after a dropped
  connection.
- **Timeouts:** async connections give up on an answer after 500 ms by default, too short for a
  slow network. Set `set_response_timeout` and `set_connection_timeout`.
- **Read-only users:** `+@read +@connection` allows `DBSIZE`, `SCAN`, `TYPE`, `MEMORY USAGE` and
  `OBJECT ENCODING`, but not `INFO` or `CONFIG GET`.
- **Small collections come whole:** `HSCAN` with `COUNT 1` returned every field of a three-field
  hash, so a page can be longer than asked for.
- **`TYPE` of module types** is the module's own name: `ReJSON-RL`, `TSDB-TYPE`, `MBbloom--`,
  `vectorset`. HyperLogLogs and bitmaps are `string`, geo sets are `zset`.
- **ACL users** made with `ACL SETUSER` are gone after a restart unless there is an ACL file.

## rmcp Notes (2026-12-18)

- `rmcp` 3.16 is the official Rust MCP SDK. Server features `server`, `macros` and
  `transport-streamable-http-server`; `StreamableHttpService` is a tower service that nests into
  an `axum` 0.8 router. `#[tool_router]` and `#[tool]` build the tool list from plain async
  methods, `Parameters<T>` turns a `JsonSchema` struct into the input schema.
- `StreamableHttpServerConfig::default()` allows only loopback `Host` headers;
  `enforce_origin_validation()` also refuses a request with an `Origin`. The bearer token is our
  own `axum` middleware in front of the service.
- The name of the calling client comes from `context.peer.peer_info()` (`client_info.name`).
- A tool call is dropped when the client disconnects. A statement that must not be left half
  read on a pooled connection therefore runs in its own spawned task.
- A tool parameter can take its schema from code: `#[schemars(extend("enum" = engine_ids()))]` and
  `#[schemars(description = settings_help())]` take any expression, so the engine list comes from
  the specs. `#[serde(flatten)]` merges shared parameters into one schema.
- Clients stop a tool call after a time of their own, some after a minute. A tool that waits for
  the user must keep working without its caller.
- A minimized window on macOS still draws on a canvas: 0.3 s for a diagram right away, 1.8 s
  after 8 minutes (measured 2026-12-24). Windows and Linux are not measured. Tauri has
  `backgroundThrottling` for macOS 14+ should it ever be suspended.
- The client for tests (`transport-streamable-http-client-reqwest`) builds a reqwest client, so
  the test process must install a rustls provider first (see below).
- PostgreSQL: a read-only transaction plus the extended protocol's parse step (one statement
  only) is a guard that needs no SQL parser.
- Claude Code expands `${VAR}` in the `url` and `headers` of `.mcp.json`, but reads its own and
  other known credential variables (`ANTHROPIC_API_KEY`, `NPM_TOKEN`, ...) as empty there: use a
  name of our own.
- Codex reads HTTP MCP servers from `[mcp_servers.<name>]` in `~/.codex/config.toml` (or a
  trusted project's `.codex/config.toml`): `url` plus `http_headers` for static headers.
  `bearer_token_env_var` would read the token from an environment variable instead.

## reqwest and rustls Notes (2026-12-17)

- Tauri already builds reqwest 0.13 without TLS. Its `rustls` feature pulls in aws-lc-rs (CMake);
  `rustls-no-provider` does not, but then a provider must be installed before building a
  `Client`, or reqwest panics. `favicon.rs` installs ring as the process default.
- rustls 0.23.48+ marks `crypto::ring::default_provider` deprecated (no post-quantum key
  exchange); it still works.
- The webview cannot read another site's bytes (CORS), so remote fetches belong in Rust.

## Name (2026-12-15)

Rejected first: Burrow (did not say "database"), TableTalk and other generic names. From a list
of 100, Oliver liked dbeam, dbrew, dbnest and dbolt (dbloom was already taken).

| Name   | Result                                                                                                                              |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| dbrew  | Free on crates.io, npm and Homebrew. Only unrelated, inactive GitHub repos. `.io`, `.sh` free; `.com` taken since 2003. **Chosen.** |
| dbeam  | `spotify/dbeam` is an active database tool: too confusing.                                                                          |
| dbnest | Crate taken; several database apps use the name.                                                                                    |
| dbolt  | Two open-source SQL clients use it.                                                                                                 |

## Logo (2026-12-15)

- Round 1: a tunnel arch ("Burrow") in purple. Rejected: looked like nothing, and no purple.
- Round 2: ten outline concepts on a purple tile. Rejected: generic.
- Round 3: twelve filled macOS-style icons on the shadcn Zinc + Blue palette. Oliver liked
  "Range select" (a grid with a selected range), "Upsert" (an arrow made of rows) and "Strata"
  (stacked data layers).
- Round 4: combinations. **Chosen: "Grid strata"**, the strata stack whose top layer is the
  range-selected grid.
- macOS icons are a filled squircle on Apple's 1024 grid; macOS 26 also gets a layered Liquid Glass
  version (`assets/brand/dbrew.icon`).

## Toolchain Notes (2026-12-15)

- TypeScript 7 is out, but typescript-eslint supports up to 6.0 (D-009).
- pnpm 12 holds back packages released less than a day ago (`minimumReleaseAge`).
- tauri-specta 2 is still a release candidate (`=2.0.0-rc.30`), pinned exactly (D-012).
- Tauri bundles Icon Composer `.icon` files directly (tauri-bundler 2.9+).
- Icon Composer has no published `icon.json` schema. Per-appearance values use
  `<key>-specializations` arrays: `[{ "value": ... }, { "appearance": "dark", "value": ... }]`.
  `fill-specializations` works on the icon and on a layer (the layer fill recolors its SVG).
  `image-name-specializations` (a different SVG per appearance) is ignored by `ictool` and `actool`,
  so put appearance-dependent colors on their own layer and give it a fill.
- `ictool` (inside Icon Composer.app) renders any appearance to PNG, see
  [assets/brand/README.md](../assets/brand/README.md).

## Agent Skills (2026-12-16)

Picked from [skills.sh](https://skills.sh) by install count and source, then read in full. All
were clean: no hidden instructions, no git writes, no network calls beyond doc links.

- **Installed:** `vercel-react-best-practices` and `vercel-composition-patterns`
  (vercel-labs/agent-skills), `shadcn` (shadcn-ui/ui, official), `rust-best-practices`
  (apollographql/skills), `vitest` (antfu/skills), `code-review-and-quality`
  (addyosmani/agent-skills).
- **Caveats:** about 30% of the React rules are Next.js or server-only. The `shadcn` skill runs
  `npx shadcn@latest info` when it loads and auto-allows shadcn CLI commands. `rust-best-practices`
  asks for `///` docs on every public item, which our no-comments rule overrides. Some examples in
  all of them use `any`, `as`, `!` or `unwrap()`.
- **Skipped:** `tauri-v2` (nodnarbnitram/claude-code-extensions): Tauri 1 config leftovers, raw
  `invoke()` instead of generated bindings, logic in `lib.rs`. `improve-codebase-architecture`
  (mattpocock/skills): needs three more skills, writes `GLOSSARY.md` and ADR files on its own, and
  its report loads CDNs. No Tauri skill on skills.sh was good enough.
- **Added later:** `code-review-skill` (awesome-skills/code-review-skill), per-language review
  guides for TypeScript, React, Rust and CSS. Clean, but: it pre-allows `Bash` and `WebFetch`,
  much of it is in Chinese, `fastapi.md` tells the agent to write and run tests, and the whole repo
  is vendored, including `.hive/` (orders for another agent tool, not linked from `SKILL.md`; ignore
  it) and two HTML pages.
