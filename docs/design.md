# Design

## Principles

- **Calm by default.** Few borders, generous spacing, one accent color. Data is the hero.
- **Keyboard first.** Every common action has a shortcut; a command palette reaches everything.
- **Safe by design.** Production is always visibly marked. Destructive actions show the SQL first.
- **Fast feels clean.** No spinners for things that can be instant; optimistic UI where safe.

## Brand

- **Name:** DBrew, with a capital D and B (D-019), the `B` in the accent blue in the lockup. The
  binary, CLI command (`dbrew mcp`), crates and packages stay lowercase.
- **Icon:** "Grid strata", data layers whose top layer is a grid with a selected range.
- **Files:** [assets/brand](../assets/brand/README.md).
- **macOS 26:** `assets/brand/dbrew.icon` is the layered Liquid Glass version (background gradient,
  grid selection, grid cells, middle layer, bottom layer). Default appearance: white to zinc-200
  tile with zinc-400 grid cells; dark: the dark tile with zinc-700 cells. The cells layer gets its
  color per appearance from a layer fill. Clear and tinted come from the system (D-021). Edit it in
  Icon Composer (`Xcode.app/Contents/Applications`).
- **Other platforms:** Windows, Linux and older macOS use the dark tile (`icon.ico`, `icon.icns`).

## Color

The UI uses the shadcn/ui preset `b1Z6BvK9Q`: Zinc base, Blue theme. Tokens are CSS variables in
`apps/desktop/src/styles/globals.css`; always use the token classes (`bg-primary`,
`text-muted-foreground`), never raw colors.

Syntax tokens `syntax-*` (plain, comment, keyword, string, number, function, operator, type,
variable) color SQL and JSON in Monaco: One Dark in dark mode, One Light in light mode. The editor
background stays on the app tokens.

`brand` is the wordmark blue (blue-400) for the `B` in DBrew, the same in both themes. `inset` is a
surface a bit darker than the dialog it sits in (settings nav and cards).

Status tokens added on top of the preset: `success` (connected, development) and `warning` (pending
edits, testing), with `destructive` for errors and production. Use them as `bg-success`,
`text-warning` and so on. Environments always use this mapping: `EnvironmentBadge`, and the
environment picker (a dot in each option, the chosen one tinted with its color). The list, labels
(`Development`, short `dev`) and colors live in one place, `components/environment.ts`.

Brand colors used in the logo (Tailwind palette):

| Name     | Hex       | Use                          |
| -------- | --------- | ---------------------------- |
| zinc-950 | `#09090b` | Dark tile bottom, background |
| zinc-800 | `#27272a` | Dark tile top                |
| zinc-700 | `#3f3f46` | Inactive grid cells (dark)   |
| zinc-300 | `#d4d4d8` | Inactive grid cells (light)  |
| zinc-400 | `#a1a1aa` | Inactive cells, light glass  |
| blue-300 | `#8ec5ff` | Active cell                  |
| blue-400 | `#51a2ff` | Accent in the wordmark       |
| blue-500 | `#2b7fff` | Selection, middle layer      |
| blue-800 | `#193cb8` | Bottom layer                 |

## Typography

Inter Variable for the interface, JetBrains Mono Variable (`font-mono`) for SQL, data cells, column
types and database messages. Both are bundled with `@fontsource-variable/*`, no web fonts.

- Data and SQL use `font-mono text-[13px]`; hints and the status bar `text-xs text-muted-foreground`.
- `NULL` is shown in muted italics, never as an empty cell.

## Theming

Light, dark and system, picked in Settings > Appearance (`ColorSchemePicker`) or with `ThemeToggle`, and saved in the local SQLite store
(`features/settings`, D-014). `main.tsx` loads it before the first render, so there is no flash.
Outside the desktop app (`pnpm dev:web`) it is not saved. Dark is the default. The theme toggles the `dark` class on `<html>`;
the data grid and Monaco read the CSS tokens and follow that class through `lib/theme-tokens.ts`
(`readTokenColor`, `subscribeTheme`), so they never hard-code colors.
A `light` or `dark` class on any element scopes the tokens to that theme inside it (the color scheme
previews use this). Planned: user themes that override the same CSS variables. Production connections get a red accent
regardless of theme.

## Components

- Base: shadcn/ui on Base UI, style `base-vega`, icons from `lucide-react`.
- Add components with `pnpm dlx shadcn@latest add <name>` in `apps/desktop`.
- Generated files in `src/components/ui/` are not edited by hand; wrap them instead.
- Review new components in the gallery at `#/components` (dev builds only: Settings > About > Open Gallery).
  Add every new shared component there with realistic database content, its states and edge cases.
- Shared app components live in `src/components/`: `DataGrid`, `SqlEditor`, `SqlFilterInput` (one
  line of SQL for a condition, Enter applies), `OptionSelect` (a small select for a fixed list of
  text options, with an optional `icon`), `PrimaryKeyIcon` and `ForeignKeyIcon` (the key icons in their colors), `CodeViewer`,
  `SqlDiffViewer`, `TreeView`, `WorkspaceTabs`, `EnvironmentBadge`, `EngineIcon`, `Shortcut`,
  `PasswordInput`, `DateField` (a day from the shadcn `Calendar` in a popover, or none, with a label for what none means: never `<input type="date">`), `PendingActions` (Save or Review, Cancel and "N pending", with an optional SQL button that shows the statements first: the one way to finish or drop changes that wait, in the bottom bar of a table and of the permission grids), `NewPasswordField` (a password someone makes up: a `PasswordInput` with Generate, which shows it, and Copy), `FormField` (label, control, then error or hint), `TextField` (a `FormField`
  with an `Input`), `SelectField` (a `FormField` with a `Select`), `SuggestInput` (a text input that suggests values and takes any other: a column type), `NameCombobox` (picks one database name, a column or a table, from a list that can be searched), `SwitchField` (label and hint
  left, `Switch` right), `SecretField` (a `PasswordInput` with its Save checkbox), `FormSection` (a title over a `bg-inset` card; each child is a row with a divider, like `SettingsSection`), `ConfirmDeleteDialog`, `CodeBlock` (text to read or copy as it is, in mono on `bg-background`: a fingerprint, a command, SQL to approve; long lines wrap), `SqlCode` (SQL or Redis commands to read in the colors of the Monaco editor), `ChangePreview` (what a change will run, or why it cannot: a `CodeBlock` with a `SqlCode`, or the message; long texts are cut), `ChangeFormDialog` (a form for one change: its fields, the preview, and the action that runs what is shown), `BrandMark` (the glyph or tile that follows the theme), `ChoiceCardGroup`
  and `ChoiceCard` (big selectable cards: color scheme, engine picker; `disabled` dims one),
  `ComingSoonBadge` (a small secondary badge on something listed but not usable yet),
  `WindowHeader` (the 48 px
  top row that drags the window and leaves room for the macOS window buttons), `ConnectionSummary`
  (engine logo, name with the environment badge right after it, host in mono, and a `status` dot before the host: green
  connected, red failed), `TooltipIconButton` (an icon button whose
  one `label` is its tooltip and `aria-label`, with an optional shortcut and a `description` line that says what the action does, for example Truncate and Drop), `ProductionBadge` (a red chip with a tooltip, in the bottom bar of a production connection), `ProductionWarning` (the red sentence after the description of a dialog that changes something on production), `ReadOnlyBadge` (the lock chip with the reason as its tooltip: a table that cannot be edited, a schema the user may not change),
  `PlugPlusIcon` (New Connection, in the toolbar and in every menu), `RowActionsMenu` (the three dots that show on hover of a row in a `group/row`, with the same items
  as its right-click menu: projects, connections, tree rows), `StatusBar` (the footer of a table or query view; `h-7`, the table view makes it `h-9` for its
  buttons), `OptionalContextMenu` (wraps a trigger in
  a `ContextMenu` only when there is a menu) and `WorkspaceTabMenu` (Close, Close Others, Close All,
  Duplicate, on the pure helpers in `tab-actions.ts`). `PanelHandle` (the line between two resizable panels; on hover and while dragging a 3 px `primary` bar is drawn over it, so nothing moves: sidebar, query view). `ThemeToggle`, `ReconnectSwitch`, `PreferenceSwitch` and `PreferenceSelect` (a switch or select bound to one saved preference) live in `features/settings`, `NotConnected` (what a tab shows while its connection is closed, with Connect), `ConnectionState` (what a
  connection shows instead of a tree: connecting, failed with Retry, not connected, empty) and
  `ConnectionSecretsDialog` (asks for the secrets that are not saved) and `HostKeyDialog` (shows
  the fingerprint of an SSH server and asks whether to trust it) in `features/connections`,
  `McpApprovalDialog` (shows the SQL an AI client wants to run on production: Deny or the red Run
  on Production; closing it denies) in `features/mcp`, `ProposalNotice` (on top of the connection
  form an AI client filled in: who did, and for an edit every changed field, old and new value) in
  `features/connection-dialog`,
  `ChangeList` (a release's changes with colored type dots) and `ReleaseNotes` (one version at a
  time with Newer and Older arrows, unreleased first) in `features/whats-new`.

## Patterns

- **Cursor:** everything clickable (buttons, links, tabs, menu items, tree rows, toggles) shows the
  pointer cursor. One unlayered rule in `globals.css` does this; do not add `cursor-pointer` by hand.
- **Right-click:** every item you can act on has a context menu with the same actions as its
  dropdown or toolbar (`ContextMenu`). `TreeView` and `WorkspaceTabs` take a `contextMenu` prop; the
  data grid has three of its own (cell, column header, row number, D-038). Workspace tabs use `WorkspaceTabMenu`. A tab with unsaved changes shows a dot in place of its close button (the X on hover); closing it, also with Close Others or Close All, asks first in an `AlertDialog`: Cancel and the red Discard. Right-click activates a tab; a tree row is only highlighted while its menu is open, never selected, opened or expanded.
- **Sidebar:** a right-click next to the tree offers New Project and New Connection, like the toolbar. The
  footer has Settings on the left and the `UpdateButton` (`features/updates`) on the right: a muted
  Check for Updates icon, a spinner, and once there is a new version the one `default` button, Update.
- **Command palette:** `CommandPalette` (`features/command-palette`) gets its groups from
  `app/palette-groups.tsx`. A row is an icon, the name, where it is in muted text and the environment
  badge or the shortcut on the right. Six rows per group until something is typed. A new screen or
  action that can be reached from anywhere gets an entry.
- **Cell editors:** a list or a calendar in a popover under the cell, a dialog for JSON (`Apply`, not
  Save: it waits with the other edits). A foreign key cell ends in an arrow in the `foreign-key` color.
- **Engine logos:** `EngineIcon` shows the full-color brand logo, no tile. A logo that is too dark
  on the dark theme gets a lighter `-dark.svg` variant (today MySQL and MariaDB). Logos are the only place
  raw brand colors are allowed.
- **Toolbars:** `size="sm"` buttons, `ghost` or `outline`, one `default` action (Run, Save). Icon-only
  buttons are a `TooltipIconButton`: the same Title Case label for the tooltip and the `aria-label`,
  plus the shortcut.
- **Buttons that delete:** a button that deletes, truncates, drops, removes or discards something
  has red text on hover: `className="hover:text-destructive"` on a `ghost` or `outline` button, or
  it is a `destructive` button. Buttons that lose nothing stay neutral: Clear Filter, Clear Search,
  Close, Stop. An action on a selection is always there and disabled while nothing is selected; it
  never appears with the selection. `src/test/destructive-buttons.test.ts` fails on a button with a
  trash or eraser icon that is not red.
- **Copy:** every copy action calls `copyText` (`lib/copy-text.ts`): a success toast only after the
  clipboard accepted the text, an error toast when it did not. The toast repeats only a short text
  (a name); for anything longer pass a label ("the source of order_total").
- **Shortcuts:** show them with `Shortcut keys={["mod", "enter"]}`. `mod` renders Command on macOS
  and Ctrl elsewhere; keys are icons or text, never typed symbols.
- **Forms:** `FieldGroup` and `Field`, labels on top, hint below, the error under the field.
  Use `TextField` or wrap a control in `FormField`, and group fields in `FormSection` cards like the
  settings pages. Only the label text is clickable, never the whole row. A "Save" checkbox sits
  right under the secret it belongs to. Validate with Zod on submit, then live while
  the user fixes the fields; a tab with an error shows a red dot and submit opens the first one.
  Passwords use `SecretField` and say they go to the keychain, or that they will be asked for
  when Save is off. Connection settings come from the engine spec (D-030): the endpoint first
  (Server: host and port, or Database File), the engine's fields as rows under it, then
  Authentication with a Method select only when there are several and the method's fields two per
  row. `ConnectionField` renders each field by its kind; never write a form for one engine.
- **Wizards:** a dialog with a `h-12` header (title, "Step 1 of 2", close), a scrolling body and a
  footer: Back on the left, the default action on the right. The engine step shows big cards
  (`EngineIcon`, label, port or "Local file"); double-click picks and continues. An engine that
  is coming soon is a disabled card with a `ComingSoonBadge` in its top right corner, and a disabled
  item with the badge in the New Connection menu. Next has a right
  arrow, Back a left one. Below the engines, "Request it on GitHub" opens a feature request. Editing opens the
  same dialog on its last step, without the step count and Back.
- **File paths:** an input with a folder button inside (`PathField`) that opens the native file
  picker; typing the path still works.
- **Dangerous actions:** every delete confirmation uses `ConfirmDeleteDialog` unless a spec says
  otherwise: title, what gets deleted, the "not reversible" warning, then on `bg-inset` any extras
  (options as checkboxes, the SQL that will run) and one field to type the name (`delete` for a Redis key, whose name can be very long), then Cancel and
  the red action, which stays disabled until the name matches (and while `disabled` is set, for
  example until the SQL to show has loaded).
- **Table view:** three rows around the grid. Top, `h-9`: a muted filter icon and a mono `WHERE`
  label, the filter input, an "Enter to apply" hint while the text differs from the applied filter, then icon buttons
  (Clear Filter, Columns, Sort; a button with something set shows its count). A failed query
  shows an `Alert` strip under the bar and keeps the last rows. Bottom, `h-9`: Reload
  (`secondary` while auto refresh is on) and the auto refresh select | Save, SQL
  (Review SQL; not on production, where Save shows it), Cancel, "N pending" in `warning` | Add Row, Duplicate, Delete, then the chips: Read-Only (lock in `warning`) and
  Production (red) | on the right the query time, paging, the row range with the estimate
  (`1-500 of ~1,234`) and the tab's limit. Both selects are borderless `OptionSelect`s. Sections
  are split by short vertical separators. Save is the one `default` button, only while there are
  pending changes. Labels collapse to icons when the panel is narrow (container queries).
- **Query view:** the editor on top, the result below, split by a `PanelHandle` (40 to 60 at
  first). Above the editor a `h-10` toolbar with Run, the one `default` button (a spinner while it
  runs, disabled while not connected), and Stop (`outline`, enabled only while a statement runs).
  Under the editor of a tab opened on a table the `SampleBar`: the table name and one `xs`
  `outline` button per sample statement. The result is the read-only grid, the code viewer for a single text of
  several lines, "Done" with the rows
  affected for a statement without rows, or the hint to run something. A failed run shows the
  `Alert` strip with the database message and no stale rows; a stopped one is titled "Query
  Stopped". An `UPDATE` or `DELETE` without a `WHERE` asks first in an `AlertDialog` with the
  statement: Cancel, which has the focus, or the red Run Anyway. The `StatusBar` has the Production
  chip on the left and the time and the row count on the right ("First 10,000 rows" when cut).
- **Diagram view:** a `h-9` toolbar (search, All Fields or Keys Only as a `ToggleGroup`, the
  Tables picker | zoom out, the zoom percent, zoom in, Fit to Screen, Auto Layout, Save Image),
  the canvas on a dot grid, and the `StatusBar` with the Production chip and the table and
  relation counts. A table is a card with a `primary` top border, the name in the header and one
  row per field: key badges (PK, FK, UK, IX) in the key colors, the name, the type in mono on the
  right and a dim NULL badge after it for a column that takes NULL. The header shows the schema
  (when there are several) and the row estimate (`~48K rows`). A diagram opens fitted, or at 85%
  from its top left corner when fitting would make it smaller; Fit to Screen always fits. Lines are muted curves from key to key with crow's foot ends; the hovered relations are
  `primary` and drawn on top, the others dim. Colors come from the theme tokens
  (`paint-diagram.ts`), never raw values, so the saved image follows the theme too.
- **Tables of data** look like the data grid, also when they are plain HTML: `StructureTable` with
  `StructureHeader` has the `grid-header` tint, 12 px semibold heads, a line between the columns,
  30 px rows with mono 13 px values (comments and words of the app in the UI font) and a sticky
  header. The columns take the width of their content and the rest of the row stays free. A row
  that can be selected has its number, which turns into a checkbox on hover (`SelectCell`,
  `SelectHead`). Its menu is on right-click and behind three dots that always show at the start of
  the row (`MenuRow`, `MenuHead`): at the far end, or only on hover, nobody finds them. A column
  that would be empty in every row is left out.
- **Color in the Structure tab** says what a thing is, with the tokens other views use. Table
  and view icons stay muted, as in the sidebar. Functions are `syntax-function`, procedures
  `syntax-keyword`, triggers `warning` (`schemaColors`). A column's type and icon take the SQL editor's color of its
  kind (`dataColors`: numbers orange, text green, dates cyan, booleans purple, JSON yellow, the
  rest blue), keys keep gold and teal. Defaults and check conditions are a `SqlText`, enum values
  `syntax-string`. Key badges are tinted (`bg-primary-key/15`), and ON DELETE CASCADE is
  `warning` because it deletes rows elsewhere. Names, sizes and counts stay plain.
- **Structure view:** two bars, the content and the `StatusBar`. The first bar (`h-9`) says where
  the tab is (the schema select, or a back button with the schema and the table) and on the right
  what can be done with it: Edit, Open, New Query, Truncate and Drop, Reload, and the Read-Only
  chip when nothing may be changed. The second (`SectionTabs`, `h-10`) has the sections with
  their counts and on the right the search or the one action of the open section (New Table, Add
  Column), an `outline` button that collapses to its icon. Content goes edge to edge, without
  cards; an empty section is a `SectionEmpty` that says what the thing is for. Functions and
  triggers are a `CodeBrowser`: the list on the left, on the right a `SourceView` with the name,
  its facts and the source in a `CodeViewer` that fills the rest. A trigger shows its flow: the
  table, the moment, the function. The status bar of a table has its rows and size.
  A row count (`RowCount`) is the number with a calculator button; a number alone does not look
  like something to click. Next to a type with listed values, `EnumValues` opens them.
  A form is a `StructureFormDialog`: title, one sentence, the fields, then on `bg-inset` the SQL
  (or what is missing to see it) and the database's message when it failed, Cancel and the
  action, which is off until the SQL is there. Every drop and truncate opens
  `ConfirmDeleteDialog` with the highlighted SQL, checkboxes for CASCADE and RESTART
  IDENTITY where the engine has them, and the name to type.
- **Users view:** the bars, tables, forms and dialogs of the Structure view. Users have the `User`
  icon, roles the `Users` icon. A `PermissionGrid` has a column per permission and a name column
  that stays while it scrolls sideways. Its boxes are `GrantCheckbox`es: dimmed when inherited or
  not allowed, with the reason as `title` (a tooltip component on thousands of cells is too slow).
  A changed cell is tinted `bg-warning/15`. The All column ticks a whole row, its head everything
  shown but the row for every database of the server; a dash means some. The `PendingBar` under it
  is the bottom bar of a table: Review, Cancel, "N pending", then what the ticks mean. `OwnUserAlert` warns before a change to the
  user the connection logs in with.
- **Keys view:** a `h-9` bar like the filter bar of a table (filter icon, mono input, "Enter to
  apply", Clear Filter, the type select, New Key, and Reload All for the keys, the open key and the number in the sidebar), then the key tree and the key, split by a
  `PanelHandle`. A group has the folder icon and its number of keys, a key the icon of its type and
  the type in mono (`key-kinds.ts`). A group of one key is shown as that key, and groups with
  nothing but a group in them as one. The key has a `h-10` header: name in mono, type badge, on the
  right the time left (`warning`, with a timer), its size, Copy Value, Reload and three dots with the items of its right-click menu (`KeyMenuItems`). Texts are edited in the code viewer, entries in the grid. The bar under them has Review, Cancel and "N pending", for entries also Add Entry, Delete, how much is there and Load More (`LoadMoreBar`). A value that cannot be edited says why there.
- **Long trees:** `TreeView` draws only the rows near the visible part once there are more than 300
  (`useVisibleRows`). It needs a `ScrollArea` around it and rows of one height.
- **Tooltips in a list** open to the side (`TooltipIconButton side="right"`): above, they cover the
  same button of the next row.
- **Tabs:** a table tab has the table icon, a query tab the file-code icon and the title
  "Query N", a diagram tab the workflow icon and the title "<Connection> Diagram", a structure
  tab the network icon and the title "<Connection> Structure", a users tab the users icon and the
  title "<Connection> Users", a keys tab the key icon and the title "<Connection> Keys". The plus next
  to the tabs opens a query on the connection in the header; an engine without SQL has none.
- **Grid selection:** the row number column shows a checkbox on hover and when selected; a
  selected row or column is tinted with `primary`. Grid text follows Settings > Font Size.
- **Empty and loading:** `Empty` with one next action; `Skeleton` shaped like the content.
- **Errors:** an `Alert` or toast with the database message in mono.
- **Connections:** clicking a closed connection connects and opens it; the chevron becomes a
  spinner while it connects, and a connection with one schema opens that schema. A failure stays
  in the row (red dot, the database message in mono, Retry), never a toast. The menu starts with
  Refresh and Disconnect when connected, Connect otherwise; schema nodes have Refresh too. A
  secret that is not saved is asked for in one small dialog, only after a click, never at startup.
  The same goes for an SSH server DBrew has not seen: "Trust This SSH Server?" with the
  fingerprint in mono. When the key differs from the trusted one, the dialog warns in red and its
  action is destructive ("Trust the New Key").
  Saving an edited connection that was connected or failed connects it again.
- **Test Connection:** a spinner in the button while it runs, then a small note left of the
  button: a green check with the server version and the time, or a red cross with "Could not
  connect". The database message of a failure comes as an error toast, never as an `Alert` in
  the dialog. Any change to the form clears the note. Toast text wraps anywhere, so a long path
  or host name stays readable.
- **Host with a tunnel:** when SSH is on, the Host field says that the host is the one the SSH
  server sees. Errors of the tunnel say what to change, not the library's error name.
- **Tree rows:** one click anywhere on a row opens or closes it (`TreeView`). A row whose click
  does something else (a table opens its tab) passes `expandOnClick` false and opens with its
  chevron or a double-click.
- **Keys:** a primary key is `text-primary-key` (gold `KeyRoundIcon`), a foreign key
  `text-foreign-key` (teal `LinkIcon`), everywhere: tree, grid header, Columns menu, inspector.
  Use `PrimaryKeyIcon` and `ForeignKeyIcon`, never color a key icon by hand. A unique key is
  `unique-key` (violet), an index muted (diagram and Structure tab).
- **Menu text:** every context and dropdown menu has items at 13 px and labels at 11 px, the size
  of the sidebar. One unlayered rule in `globals.css` sets it; never set a text size on a menu or
  its items.
- **Menu icons:** every menu item has an icon (checkbox and radio items have their mark instead);
  `src/test/menu-icons.test.ts` fails on an item without one. They are muted; only a destructive item has a red icon. One unlayered rule in
  `globals.css` does this for context and dropdown menus; do not color menu icons by hand.
- **Scrolling:** no overscroll bounce anywhere (`overscroll-none` on every element in
  `globals.css`).
- **Scrollbars:** one look everywhere, the thin rounded `bg-border` thumb of the sidebar. A
  scrolling region is a `ScrollArea`; to cap its height, put the max height on its viewport
  (`[&>[data-slot=scroll-area-viewport]]:max-h-96`), not on the root, which does not scroll.
  Where a native scroller cannot be avoided (the data grid, `CodeBlock`, a wizard body),
  `globals.css` gives it the same scrollbar. Never leave a default scrollbar or style one by hand;
  a strip that scrolls sideways (tabs, toolbars) hides it with `no-scrollbar`.
- **App layout:** a resizable sidebar (220 to 440 px, collapses to nothing with `Cmd/Ctrl+B` or by
  dragging past the minimum) and the main panel. Both start with a 48 px (`h-12`) `WindowHeader`. The
  resize border turns `primary` on hover and while dragging.
- **Window chrome:** no system title bar. On macOS the window buttons float over the top left of the
  sidebar (`titleBarStyle: Overlay`, `trafficLightPosition` 18, 26), centered on the 48 px header;
  `WindowHeader windowControls` leaves room for them, on the main panel only while the sidebar is
  collapsed, and not in full screen (`useWindowControlsInset`). Windows and Linux keep the native
  title bar for now. Empty header space drags the window; mark text inside it `data-drag-through`.
- **Search fields** in side panels use `SearchInput` (ghost, background on hover and focus); opening
  a dialog never focuses its search.
- **Sidebar rows:** a ghost search field ("Search": connection name, host, database, project, and
  the tables and views of connected databases; a connection with a matching table opens with only
  those tables, their folders open), then New Project and New Connection (plug icon, a menu
  of the engines with "New Connection..." at the bottom), all ghost. Projects are
  folders (chevron, icon, name, count); the hover covers the whole row. Connections are two-line
  cards (engine logo, name, environment badge, host in mono). Projects, connections and tree rows
  without a detail (not columns) show a `RowActionsMenu` on hover with the right-click items. Sidebar
  text is 1 px under the usual sizes: rows 13 px, counts and notes 11 px, mono hosts and column
  types 10 px (`ConnectionSummary size="sm"`). Sidebar menus (right-click and three dots) have
  the menu text of every menu (see Menu text). Both open and close with the chevron row and can be
  dragged.
- **Selection:** the sidebar highlights only the table (or the database of the keys) of the active tab. Clicks do not leave
  other rows highlighted. Tables open a tab and functions their source; columns and folders are information. Schema nodes
  carry a `kind` (folder, table, view, function, column, keys) and menus branch on it, never on the
  icon.
- **Settings:** one dialog with a searchable nav on the left (pages, then projects, About at the
  bottom) and a breadcrumb header. Nav and cards use `bg-inset`; icons in row buttons are muted, except on destructive buttons. Pages are `SettingsSection` cards of `SettingsRow`s: title and
  description on the left, the control on the right. Add a searchable setting to
  `settings-items.tsx`.
