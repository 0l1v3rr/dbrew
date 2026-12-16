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
