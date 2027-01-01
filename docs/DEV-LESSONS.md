# Dev Lessons

One line per lesson: date, what happened, the rule now. Newest first.

- 2027-01-01: The arrow keys did nothing in the calendar: the generated `calendar.tsx` makes a `ref` for
  the day button and never passes it on. Fixed by hand in the generated file; check it again after
  every `shadcn add calendar`, and try a generated component with the keyboard before using it.
- 2027-01-01: Cmd+Enter in the JSON dialog added a line instead of applying: Monaco takes its keys before
  a listener on a parent. A shortcut that must win over an editor listens in the capture phase.
- 2026-12-26: The permission grid got its own Discard and Review buttons and a native date input,
  though the table's bottom bar had Save, Cancel and "N pending" and shadcn has a calendar. Oliver
  had asked for consistency many times. Before building a bar, button or input, look for the screen
  that already does the same job and extract its part (now `PendingActions`, `DateField`).
- 2026-12-26: One tick in a grid of 3,500 checkboxes took 760 ms, though React needed 10: Base UI
  puts a hidden form input next to every checkbox, and painting them all is slow. Hide the input
  where nothing submits a form, and measure a large list in the browser, not only in React.
- 2026-12-26: Disabled checkboxes were not dimmed. Base UI renders a `span`, which `disabled:`
  never matches. Style its states with `data-disabled:`, and look at every state on a screenshot.
- 2026-12-26: PostgreSQL answers a `REVOKE` of a grant someone else made with success and changes
  nothing. Check the catalog after a change to permissions, never only that the SQL ran.
- 2026-12-25: `ORDER BY collation` is a syntax error in PostgreSQL, where `collation` is a reserved
  word, though `AS collation` works. Use `ORDER BY 1, 2` or another alias, and run catalog queries
  against the test databases before building on them.
- 2026-12-24: After New Table saved, its form came back empty: a refresh sets the connection to
  "connecting" for a moment, the tab body unmounts, and a form that waited for its closing
  animation was mounted anew. State that must not survive a save is cleared before the refresh,
  not after an animation.
- 2026-12-24: MariaDB refused `CHECK (...) COMMENT '...'`: a column check comes last. The test that
  edits every kind of column and compares `SHOW CREATE TABLE` found it; test a rewrite of
  something by changing it there and back.
- 2026-12-18: Opening the first query tab next to a table tab left the app blank. All tabs shared
  one `Suspense`, so loading the second lazy view suspended it again, React disconnected the
  effects of the mounted tab and `@monaco-editor/react` then set a model on its disposed editor.
  Every lazy view gets its own `Suspense`; test a new kind of tab next to an open tab of another
  kind.
- 2026-12-17: The MySQL seed did not run on MariaDB: `cte_max_recursion_depth` is
  `max_recursive_iterations` there, `UUID_TO_BIN` does not exist, and InnoDB strict mode refuses a
  row over 8 KB that MySQL accepts. MariaDB has its own seed folder; try a seed with `db:up`.
- 2026-12-17: `docker compose up --wait` failed because the one-shot `redis-seed` container exited,
  and `pg_isready` over the socket reported healthy while init scripts were still running. Seed
  Redis with `docker compose exec` after `up`, and health-check PostgreSQL over TCP
  (`-h 127.0.0.1`).
- 2026-12-17: The MySQL image runs init scripts with a non-utf8mb4 client charset, so unicode in
  seeds was double-encoded ("Data too long"). Start every MySQL seed with `SET NAMES utf8mb4;`.
- 2026-12-16: An agent ran `git rm --cached` to delete a file and so staged a change, which
  Oliver's rules forbid; it had to be unstaged again. Delete files with plain `rm` and never touch
  the index unless asked.
- 2026-12-16: The engine picker copied the color scheme picker's radio cards instead of reusing
  them, and the copies drifted (thinner border, hover lost the selected color). Extract a shared
  component the second time a pattern appears (now `ChoiceCard`, see "Reuse first" in AGENTS.md).
- 2026-12-16: `npx prettier --write src` run inside `apps/desktop` skipped the root
  `.prettierignore` and reformatted the generated `components/ui/` files. Format only with
  `pnpm format` from the repo root.
- 2026-12-16: After `pnpm add`, a long-running shared dev server answered the new deps with
  `504 (Outdated Optimize Dep)` and the page stayed blank. Restart the dev server after adding
  dependencies (ask first if someone else started it).
- 2026-12-16: Monaco ignored our `string` and `keyword` colors for SQL because the base theme has
  more specific `string.sql` rules. Theme rules must also cover the language postfix (`.sql`); check
  with `monaco.editor.tokenize` and `colorize`.
- 2026-12-16: The generated shadcn `scroll-area.tsx` had an unused `React` import that broke
  `tsc -b`, and `hooks/use-mobile.ts` (added with `sidebar`) fails our ESLint rules. Generated
  files are fixed minimally or ignored in ESLint and Prettier like `components/ui/`; recheck after
  every `shadcn add`.
- 2026-12-16: react-resizable-panels 4 reads number sizes as pixels and strings as percent, so
  `defaultSize={40}` is 40 px. Pass `defaultSize="40"` for 40%.
- 2026-12-16: Two agents started Vite at the same time and Vite 8 refused the second
  (`vite:command-lock`). Share one dev server instead of starting another.

- 2026-12-15: A dark-mode SVG swap in `dbrew.icon` (`image-name-specializations`) was silently
  ignored, so dark mode showed the light grid. Recolor per appearance with a layer
  `fill-specializations`, and check every rendition with `ictool` before building.

- 2026-12-15: `pnpm dev` failed with `failed to run 'cargo metadata' command` because the terminal
  was opened before Rust was installed. Open a new terminal (or restart the editor) after installing
  a toolchain. Fix in [development.md](development.md#troubleshooting).

- 2026-12-15: Vitest runs in jsdom, where `import.meta.url` is not a `file:` URL, so `readFileSync`
  with it fails. Read repo files with a Vite `?raw` import instead.
- 2026-12-15: `pnpm dev` failed with `Cannot find module .../corepack/v1/pnpm/12.29.0/bin/pnpm.cjs`.
  Old corepack shims in the Node bin folder shadowed the real pnpm inside scripts, and that corepack
  cannot run pnpm 12. Fix in [development.md](development.md#troubleshooting).
- 2026-12-15: typescript-eslint rejects TypeScript 7, so the repo stays on TypeScript 6.0 (D-009).
- 2026-12-15: pnpm 12 holds back packages released less than a day ago; widen the version range
  instead of adding `minimumReleaseAgeExclude`.
- 2026-12-16: The kebab-case rename left `App.tsx` capitalized in git, which broke `tsc -b`. With
  `core.ignorecase=true` git does not see a case-only rename done with `mv`; record it with
  `git mv -f Old.tsx old.tsx`.
- 2026-12-17: A dev build saved a connection before D-030 changed the config format, and one
  unreadable row then broke the whole list at startup. Once anything is saved, even only on a dev
  machine, a format change needs a migration (0003) and a test with an old row.
- 2026-12-17: The "could not load" toast showed twice because React StrictMode runs effects twice
  and the `catch` did not check the effect's `active` flag. Guard every branch after an `await`.
- 2026-12-17: A SQLite migration built `savedSecrets` with a subquery inside `json_object` and
  stored a string, not an array. Wrap JSON subqueries in `json(...)`; see
  [research.md](research.md#sqlx-notes-2026-12-17).
- 2026-12-17: The first SSH tunnel test failed for the user with `localhost` as the database host
  and the `.pub` file as the key, and the errors ("ConnectFailed", "Could not read key") did not
  say why. With a tunnel the host is looked up on the SSH server: say so next to the field and in
  the error, and translate library errors into what the user should change.
- 2026-12-17: Table pages select `column::text AS column`, and `ORDER BY column` then sorted the
  text (10 before 9). In PostgreSQL an output name wins over a column name in ORDER BY: qualify
  sort columns with the table (`ORDER BY t.column`).
- 2026-12-17: Writes cast with `format_type(atttypid, NULL)`, which gives `character` for
  `char(2)` and cut values to one character. Cast to the schema-qualified type name and let the
  column apply its own length.
- 2026-12-17: Enter in the filter bar did nothing once a second tab was open: Monaco's
  `addCommand` is global, so the last mounted input took Enter for all of them. I had tested
  with one tab only. Test per-tab features with two tabs open; bind editor keys with `addAction`.
- 2026-12-17: Duplicating a row of `all_types` failed on Save: its `id` is `GENERATED ALWAYS AS
IDENTITY`, which refuses any value, and we only treated generated columns as read-only. Test
  writes against the edge-case tables of [test-data.md](test-data.md), not only `shop`.
- 2026-12-17: The grid looked blurry "sometimes". A canvas that starts at a fractional pixel is
  resampled by the browser; any resizable panel can cause it. Measure `getBoundingClientRect()`
  before blaming fonts; see [research.md](research.md#glide-data-grid-notes-2026-12-16).
- 2026-12-18: The first query tabs shipped without the sample buttons Oliver had asked for, and I
  reported an unwanted behaviour (right-click opened the table) as a note instead of fixing it.
  Before handing over, go through the request sentence by sentence and tick every ask, also the
  ones marked "not important"; a behaviour I would not want myself is a bug to raise as a question.
- 2026-12-18: Run did nothing with the cursor on the empty line under a statement. A command
  that silently does nothing reads as broken: make it pick the nearest sensible target.
- 2026-12-18: The first MCP server ran a statement in a task of its own but wrote the activity
  log from the request, so a change could finish unlogged when the client went away. Work that
  outlives its caller must write its own record in the same task; test it by giving up on a slow
  call.
- 2026-12-19: The diagram's right-click menu came out larger than the sidebar's, because the
  compact menu text was a class each menu had to add. A look every instance must share belongs
  in one global rule, not in a helper each caller has to remember.
- 2026-12-31: Enter did nothing in a filter input inside a `<form>`: a Base UI `Select` in the same
  form adds a hidden input, and a browser submits on Enter only with one input or a submit button.
  The test passed because it used `fireEvent.submit`. Rule: handle Enter with `onKeyDown`, and test
  the key, not the submit.
- 2026-12-31: Two tests of the Structure tab failed now and then: Monaco was loading in jsdom, which
  has no `document.fonts`, and it depended on the speed whether a test still ran then. Rule: a test
  of a view with a `CodeViewer` mocks it.
- 2026-12-31: `prettier --write` inside `apps/desktop` reformatted the generated `components/ui/`,
  because the ignore file is in the root. Rule: run Prettier from the root (`pnpm format`).
