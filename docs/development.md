# Development

## Install Once (macOS)

1. **Xcode Command Line Tools:** `xcode-select --install` (skip if Xcode is installed).
2. **Rust:** install [rustup](https://rustup.rs), then open a **new** terminal (or run
   `source ~/.cargo/env`) so `cargo` is on your PATH. The repo's
   `rust-toolchain.toml` picks the stable toolchain with Clippy and rustfmt automatically.
   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   ```
3. **Node.js 24+** (see `.node-version`), through your version manager of choice.
4. **pnpm:** the version is pinned in `package.json` (`packageManager`).
   ```bash
   npm install -g pnpm@12.29.0
   ```
5. **Dependencies:** `pnpm install` in the repo root.
6. **Docker** (optional): only for the test databases.

Linux and Windows need extra system packages, see the
[Tauri prerequisites](https://tauri.app/start/prerequisites/).

## Daily Commands

| Command        | What it does                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`     | Opens the desktop app. React reloads instantly on save; Rust changes rebuild and restart the app.                   |
| `pnpm dev:web` | UI only at http://localhost:1420, no Rust. IPC calls return nothing.                                                |
| `pnpm check`   | Format, lint, typecheck, tests. Run it before every push: there is no CI (D-018).                                   |
| `pnpm format`  | Fix formatting (Prettier and rustfmt).                                                                              |
| `pnpm test`    | Vitest and `cargo test --workspace`.                                                                                |
| `pnpm test:db` | Driver and MCP tests against the test databases. Run `pnpm db:up` first.                                            |
| `pnpm build`   | Release build and installers in `target/release/bundle/`.                                                           |
| `pnpm db:up`   | Start the seeded test databases and the SSH bastion (Docker), write the SQLite file, SSH keys and TLS certificates. |
| `pnpm db:down` | Stop them and delete their data.                                                                                    |

## Testing Locally

You do not need to install the app while developing. `pnpm dev` runs the real desktop app from
source with hot reload. The first run compiles all Rust dependencies and takes a few minutes; after
that, starts take seconds.

`pnpm dev` runs as **DBrew Dev** (identifier `app.dbrew.dev`, D-040): its own data folder and
keychain entries, apart from an installed DBrew (`app.dbrew.desktop`). Both can run at the same
time. On macOS the data folders are `~/Library/Application Support/app.dbrew.dev` and
`~/Library/Application Support/app.dbrew.desktop`; delete the dev one to start from scratch.

Build an installable app only when you want to try the release version (startup speed, icon,
bundle size): `pnpm build`, then open `target/release/bundle/macos/DBrew.app` or the `.dmg` in
`target/release/bundle/dmg/`. Unsigned builds may need right-click, Open the first time.

## MCP Server

`pnpm dev` serves MCP as `dbrew-dev` on `http://127.0.0.1:7481/mcp`; an installed DBrew is `dbrew`
on 7480, with its own token (D-041). Settings > MCP shows the status, copies the token and the
setup, sets the AI access of each connection and lists every call.

- **Claude Code in this repo:** `.mcp.json` already names `dbrew-dev` and reads the token from
  `DBREW_DEV_MCP_TOKEN`. Copy the token in Settings > MCP, put `export DBREW_DEV_MCP_TOKEN=...`
  into your shell profile (never into the repo), start `pnpm dev`, then `claude`. Without the
  variable or the running app the server just shows as failed.
- **MCP Inspector:** `npx @modelcontextprotocol/inspector`, transport Streamable HTTP, the URL
  above and the header `Authorization: Bearer <token>`. Good for calling one tool by hand.
- **Tests:** `cargo test -p dbrew-mcp` (no database needed) and `pnpm test:db` for the tools
  against the seeded PostgreSQL. To see the approval dialog, mark a test connection as Production,
  give it Read and Write, and let a client call `execute` on it.
- **Port in use:** Settings > MCP says so; pick another port there.

## Debugging

- **UI:** right-click in the app window, Inspect Element, for the webview DevTools (dev builds
  only).
- **Rust:** `println!` and `eprintln!` show in the terminal running `pnpm dev`. rust-analyzer in VS
  Code gives inline errors.
- **Generated bindings out of date:** run `cargo test -p dbrew-desktop` or start `pnpm dev`.
- **Log file (D-043):** `~/Library/Logs/app.dbrew.dev/dbrew.log` for `pnpm dev`,
  `~/Library/Logs/app.dbrew.desktop/dbrew.log` for the installed app (on Windows under
  `%LOCALAPPDATA%\<identifier>\logs`). Use `log::info!` and `log::warn!` in the shell; never log
  queries, data, connection details or secrets.
- **Updates:** dev builds never check (D-042). To try the updater, install a published release
  and publish a newer one.

## Test Databases

`pnpm db:up` starts these from `compose.yaml` and writes the SQLite file, each seeded with the
same `shop` dataset plus edge-case tables; [test-data.md](test-data.md) lists what is in them and
what to test with it. Ports are unusual on purpose so they do not clash with databases you already
run. These are local test logins, not secrets. Keep this table in step with `compose.yaml` and
`docker/seed/`: change it in the same change as they do.

| Connection    | Host        | Port    | Database                                                              | User and password                  | Read-only user (password `dbrew`)                    |
| ------------- | ----------- | ------- | --------------------------------------------------------------------- | ---------------------------------- | ---------------------------------------------------- |
| PostgreSQL 18 | `localhost` | `54320` | `shop` (schemas `public`, `reporting`, `inventory`), `playground`     | `dbrew` / `dbrew`                  | `dbrew_readonly`: `public`, `reporting`, `inventory` |
| MySQL 8.4     | `localhost` | `33061` | `shop`, `reporting`, `playground`                                     | `dbrew` / `dbrew`                  | `dbrew_readonly`: `shop`, `reporting`                |
| MariaDB 11.8  | `localhost` | `33062` | `shop`, `reporting`, `playground`                                     | `dbrew` / `dbrew`                  | `dbrew_readonly`: `shop`, `reporting`                |
| SQLite        | file        |         | `docker/data/shop.sqlite`                                             | none                               | none                                                 |
| Redis 8       | `localhost` | `63790` | index 0 (`shop:*`), 1 and 15 (`playground:*`)                         | no user, no password               | ACL user `dbrew_readonly`: read commands only        |
| SSH bastion   | `localhost` | `22220` | tunnel to `postgres:5432`, `mysql:3306`, `mariadb:3306`, `redis:6379` | `dbrew` / `dbrew` or a key (below) |                                                      |

The database servers also have `dbrew_analyst` (reads `reporting` through the role `dbrew_reporting`)
and `dbrew_admin` (manages users), password `dbrew`. MySQL and MariaDB have `root` / `dbrew`.

To try an SSH tunnel, use the bastion as the SSH server (user `dbrew`) and the name and port the
bastion sees as the database host, for example `postgres` and `5432`. Not `localhost`: the bastion
is its own container, so nothing listens on its port 5432. It accepts the password
`dbrew` and the keys `db:up` writes to `docker/data/ssh/`: `id_ed25519` (no passphrase) and
`id_ed25519_passphrase` (passphrase `dbrew`). Rebuilding the bastion image gives it a new host
key, which is how to see the "key changed" warning.

Redis also listens with TLS on port `63791` (`6380` from the bastion). `db:up` makes its
certificate for `localhost` and `redis` and the authority that signed it in `docker/data/tls/`, which
needs `openssl`. To use it in the app, add `ca.crt` to the trusted certificates of your system;
or turn Verify Certificate off; with neither, DBrew refuses the connection.

Seeds live in `docker/seed/`. The SQLite file needs only Node (`node docker/seed/sqlite.mjs`).
`pnpm db:down` deletes everything; the next `db:up` seeds again. To reseed after changing a seed,
run `pnpm db:down` first: the containers seed only an empty database.

## Adding Things

- **shadcn/ui component:** `cd apps/desktop && pnpm dlx shadcn@latest add <name>`.
- **Rust dependency used by several crates:** add it to `[workspace.dependencies]` in the root
  `Cargo.toml`, then `dep.workspace = true` in the crate.
- **New crate:** `crates/<name>` with `version.workspace = true` and `[lints] workspace = true`.
- **App icons:** edit `assets/brand/app-icon.svg`, then `pnpm icons`.

## Agent Skills

All skills live in `.agents/skills/` (Codex reads them there). `.claude/skills` is one symlink to
that folder, so Claude Code sees the same skills without per-skill links. Our own `release` skill
sits next to the third-party ones. The `skills` CLI records each third-party source and hash in
`skills-lock.json`. The files are vendored as-is, so Prettier and ESLint ignore the folder.

```bash
export DISABLE_TELEMETRY=1
npx skills add <owner/repo> -s <skill> -a claude-code codex -p -y   # add one
npx skills update -p                                                # update all
npx skills install                                                  # restore from the lock file
```

Read every file of a new or updated skill before it lands, and add it to the table in `AGENTS.md`.
Why each skill was picked or skipped is in [research.md](research.md#agent-skills-2026-12-16).

## Editor

VS Code with the recommended extensions in `.vscode/extensions.json`: Tauri, rust-analyzer, ESLint,
Prettier and Tailwind CSS IntelliSense. Format on save is on.

## Troubleshooting

**`Cannot find module .../corepack/v1/pnpm/<version>/bin/pnpm.cjs`:** an old `corepack enable`
left `pnpm` shims in your Node bin folder (with Volta: `~/.volta/tools/image/node/<version>/bin`).
Scripts put that folder first on the PATH, so nested `pnpm` calls hit corepack, which cannot run
pnpm 12. Remove the shims, then check that the real pnpm answers inside scripts:

```bash
rm ~/.volta/tools/image/node/*/bin/pnpm ~/.volta/tools/image/node/*/bin/pnpx
pnpm exec pnpm --version
```

**`cargo: command not found` or `failed to run 'cargo metadata' command` right after installing
Rust:** the terminal was opened before Rust was installed, so `cargo` is not on its PATH. Open a new
terminal or run `source ~/.cargo/env`. Terminals inside an editor (VS Code and similar) inherit the
editor's environment, so restart the editor.
