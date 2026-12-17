# dbrew-drivers

The built-in database drivers behind one `Driver` trait (D-016) and `Sessions`, the open
connections of the running app. No Tauri dependency. Tests against the seeded test databases are
opt-in: `pnpm db:up`, then `pnpm test:db`.
