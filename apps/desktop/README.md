# @dbrew/desktop

The dbrew desktop app: a React UI in `src/` and the Tauri shell in `src-tauri/`.

Run everything from the repo root: `pnpm dev`, `pnpm check`, `pnpm build`. See
[docs/development.md](../../docs/development.md) and [docs/architecture.md](../../docs/architecture.md).

| Path                      | Contents                                             |
| ------------------------- | ---------------------------------------------------- |
| `src/app/`                | App shell and layout                                 |
| `src/features/`           | One folder per feature (`api.ts`, components, tests) |
| `src/components/ui/`      | shadcn/ui components (generated)                     |
| `src-tauri/src/`          | Tauri setup and commands                             |
| `src-tauri/capabilities/` | What the webview may call                            |
| `src-tauri/icons/`        | Generated platform icons (`pnpm icons`)              |
