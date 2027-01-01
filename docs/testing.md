# Testing

Tests protect the key behavior so we can move fast without breaking things. Test what the code
does, not how it does it.

## Layers

| Layer                 | Tool                           | Where                                                                 | Runs                                                    |
| --------------------- | ------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------- |
| Rust unit             | `cargo test`                   | `#[cfg(test)] mod tests` next to the code                             | Always                                                  |
| Rust database         | `cargo test` + test databases  | `crates/dbrew-drivers/tests/*.rs`, `crates/dbrew-mcp/tests/server.rs` | `pnpm test:db`, needs `pnpm db:up`                      |
| TS unit and component | Vitest, Testing Library, jsdom | `x.test.ts(x)` next to the file                                       | Always                                                  |
| End to end            | WebdriverIO + `tauri-driver`   | `apps/desktop/e2e/`                                                   | Planned, Linux and Windows CI only (no macOS WebDriver) |

`pnpm test` runs Vitest and `cargo test --workspace`. Database tests are `#[ignore]`d there, so
`pnpm check` needs no Docker; run `pnpm test:db` whenever you touch a driver or the SSH tunnel
(`tests/ssh.rs` goes through the `bastion` container to the seeded PostgreSQL and MySQL) or the
MCP server.
`crates/dbrew-mcp/tests/server.rs` starts the real HTTP server on a free port and talks to it
with the `rmcp` client, as an AI client would: the tests of the token, the `Origin` check and the
tool list always run, the ones that reach a database are `#[ignore]`d. A diagram for an AI client
is drawn on a canvas, so check `get_diagram` in the running app, also with the window minimized.

## Rules

- **Behavior over implementation.** Assert on what a user or caller sees: rendered text, returned
  values, SQL produced. Do not assert on internal state or private functions.
- **Query like a user.** In component tests use `getByRole`, `getByLabelText` and `getByText`.
  Avoid test ids unless nothing else works.
- **One reason to fail.** Each test checks one behavior and its name says which one, as a sentence:
  `"shows the error when the backend call fails"`.
- **Arrange, act, assert,** separated by a blank line.
- **No shared mutable state.** Tests run in any order. Fixtures are built inside the test or in a
  small factory.
- **Mock only the boundary.** In the UI, mock Tauri commands with `mockCommands()` from
  `src/test/tauri.ts`, never our own modules. In Rust, test the core directly; use real test
  databases for driver code instead of mocks. The keychain is the store's boundary: store tests use
  `MemorySecrets`, or `LockedKeychain` (every call fails) to check what happens when it fails.
- **Selects in jsdom.** A Base UI `Select` ignores a click on an option there: open it with a
  click on the combobox, then `fireEvent.keyDown(option, { key: "Enter" })`.
- **Bugs get a failing test first,** then the fix.
- **Table-driven** where several inputs share one rule (Rust: loop over cases; Vitest: `it.each`).
- **Fast.** Unit and component tests take seconds. Slow tests get their own command.

## What Must Be Tested

- Every Tauri command: its result shape (Rust) and the UI states that use it (success, error,
  outside the desktop app).
- Type mapping between database values and the grid, per engine, against the test databases.
- SQL generation for pending changes, including quoting and NULLs.
- The table view through its pure parts (`table-rows.ts`, `table-columns.ts`, `pending-changes.ts`,
  `clipboard-text.ts`), its hook and its bottom bar. The grid itself draws on a canvas, which
  jsdom does not have: check it in the running app. `table-view.test.tsx` mocks it, to test what
  Save, Review SQL and Delete Rows ask before they write (D-060).
- Cell editors: the text rules (`json-text.ts`, `date-text.ts`) and each editor on its own; that they open
  over the cell, and the arrow of a foreign key, in the running app. Every value a driver offers for
  an enum or a boolean is saved and read back per engine.
- The SQL shown for row changes, per engine against the test databases: it is run, and has to leave
  the same values, with quotes, backslashes, NULL and binary data. Which statements have no `WHERE`
  of their own is unit tested in `sql/scan.rs`.
- The diagram through its pure parts (`diagram-model.ts`, `diagram-layout.ts`,
  `diagram-scene.ts`, `viewport.ts`), its hook and its DOM parts (toolbar, Tables picker). The
  canvas (drawing, pan, zoom, drag, the saved image) is checked in the running app. Whether a
  foreign key is unique and takes NULL, and which columns take NULL, are unique or indexed, are
  tested per engine against the test databases.
  A test that renders a `Command` (cmdk) stubs `ResizeObserver` and `scrollIntoView`, which jsdom
  lacks, in `beforeEach`: `unstubGlobals` removes a stub made in `beforeAll` before the first test.
- The Structure tab through its pure part (`structure-model.ts`), its hook and its view with
  mocked commands: the list, the table page, every change with its dialog, what is disabled. What
  a change may do is decided by the driver: the SQL of every change (`sql/structure.rs`), what
  each engine allows by kind and privilege (unit tests next to each `structure.rs`) and, against
  the test databases, the sizes and comments, the read-only user, an id that is not one relation
  (never part of the SQL) and every change for real on a scratch table, from New Table to Drop. On
  MySQL and MariaDB one test edits every kind of column and expects `SHOW CREATE TABLE` unchanged.
  Functions and triggers with their source and enum values on every engine that has them (their
  ids must be the ones of the schema tree). Checks as each engine reports them, and `count_rows` with a filter, a view and a bad filter.
  Create Database for real on every server engine, with an encoding and a collation; on MariaDB
  every collation it lists. The MCP tests use the connection it adds, and check that nothing is
  created on production without approval.
  The forms through `structure-form-model.ts` (when a form is a change, and which) and the view.
- Users and permissions (D-055): `tests/access.rs` runs the same scenarios on PostgreSQL, MySQL and
  MariaDB: create, log in as, grant, revoke, edit and drop a user, a role that works at the next
  login, permissions through a role, what the grant option allows, names that are not in the
  catalog. The password is never in the SQL that is shown. Where a permission comes from is unit
  tested in `sql/access.rs`; the pending ticks and the user form through `access-model.ts` and
  `user-form-model.ts`, and the view with mocked commands.
- Redis (`tests/redis.rs`): every seeded type, paging through keys and large collections without a
  gap, names that are no text, field and key TTLs, the read-only user, connecting again after the
  connection was lost. Tests that write use the databases 2 and 3. TLS (`tests/redis_tls.rs`): a
  trusted certificate, one that is not, one for another host, one that is not verified, through the
  bastion, and TLS set wrong. That the host name always reaches the server is tested in `redis/tls.rs`. A test that needs the test CA runs itself again with `SSL_CERT_FILE`.
- Redis commands (D-058): parsing and replies in `redis/command.rs`; against the server every kind
  of read, a list of commands that read-only must refuse without changing a key, and Stop.
- Editing keys (D-059), against the server: every type of key, the expiry that has to stay, a key that
  changed in the meantime, bytes that are no text, commands other than the shown ones, the
  read-only user. In the UI the edits through `key-change-model.ts` and the dialogs with mocked
  commands.
- The Keys tab: grouping, paging and the time left through `key-model.ts`, the view with mocked
  commands (filter, Load More, a page without a match, a key that expires).
- MCP permission checks: a forbidden action must be refused, by the access check (`tools.rs`
  tests) and by the database (`run_read_only` in `tests/postgres.rs`, `tests/mysql.rs` and
  `tests/sqlite.rs`: every kind of write, and a write after `COMMIT`). SQLite tests that write
  work on a copy of the seeded file.
- MCP workspace tools (`workspace.rs`, `connection_draft.rs` tests): nothing is saved unless the
  user saves it, the AI access never changes, and the user sees every changed field.
- Anything that touches secrets: they must never appear in logs, errors or MCP output.

## Test Databases

`pnpm db:up` starts PostgreSQL, MySQL, MariaDB and Redis and writes a SQLite file, all seeded with a `shop`
dataset and edge-case tables; `pnpm db:down` removes them and their data. Connection details are in
[development.md](development.md#test-databases). What is seeded and the use cases to test against
it are in [test-data.md](test-data.md).

## Generated Bindings

`cargo test` regenerates `apps/desktop/src/bindings.gen.ts` and `engines.gen.ts`. If that leaves
them changed, commit the regenerated files with the Rust change. UI tests use the real engine
specs from `engines.gen.ts`; a spec that no engine has yet (several auth methods, choice fields)
is a fixture built inside the test. There is no CI to catch it (D-018).
