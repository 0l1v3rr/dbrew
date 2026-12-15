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

Inter Variable (bundled with `@fontsource-variable/inter`). Monospace for SQL and data cells will be
decided with the grid.

## Theming

Dark is the default for now (`class="dark"` on `<html>`). Planned: follow the system setting, plus
user themes that override the same CSS variables. Production connections get a red accent
regardless of theme.

## Components

- Base: shadcn/ui on Base UI, style `base-vega`, icons from `lucide-react`.
- Add components with `pnpm dlx shadcn@latest add <name>` in `apps/desktop`.
- Generated files in `src/components/ui/` are not edited by hand; wrap them instead.
