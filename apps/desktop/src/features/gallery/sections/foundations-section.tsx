import {
  DatabaseIcon,
  KeyRoundIcon,
  PlayIcon,
  ServerIcon,
  TableIcon,
  TerminalIcon,
} from "lucide-react";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";
import { cn } from "@/lib/utils.ts";

const colorPairs = [
  { name: "background", surface: "bg-background", text: "text-foreground" },
  { name: "card", surface: "bg-card", text: "text-card-foreground" },
  { name: "popover", surface: "bg-popover", text: "text-popover-foreground" },
  { name: "primary", surface: "bg-primary", text: "text-primary-foreground" },
  { name: "secondary", surface: "bg-secondary", text: "text-secondary-foreground" },
  { name: "muted", surface: "bg-muted", text: "text-muted-foreground" },
  { name: "accent", surface: "bg-accent", text: "text-accent-foreground" },
  { name: "sidebar", surface: "bg-sidebar", text: "text-sidebar-foreground" },
];

const statusColors = [
  { name: "success", className: "bg-success", use: "Connected, development" },
  { name: "warning", className: "bg-warning", use: "Pending edits, testing" },
  { name: "destructive", className: "bg-destructive", use: "Errors, production" },
  { name: "border", className: "bg-border", use: "Dividers, grid lines" },
  { name: "ring", className: "bg-ring", use: "Focus rings" },
];

const syntaxColors = [
  { name: "keyword", className: "text-syntax-keyword", sample: "SELECT" },
  { name: "function", className: "text-syntax-function", sample: "sum()" },
  { name: "string", className: "text-syntax-string", sample: "'paid'" },
  { name: "number", className: "text-syntax-number", sample: "42" },
  { name: "operator", className: "text-syntax-operator", sample: ">=" },
  { name: "type", className: "text-syntax-type", sample: "numeric" },
  { name: "variable", className: "text-syntax-variable", sample: '"total"' },
  { name: "comment", className: "text-syntax-comment italic", sample: "-- note" },
];

const typeScale = [
  { token: "text-xl font-semibold", use: "Page titles", sample: "Connections" },
  { token: "text-base font-medium", use: "Panel titles", sample: "Table structure" },
  { token: "text-sm", use: "Body, menus, forms", sample: "Run the query to see results here." },
  {
    token: "text-xs text-muted-foreground",
    use: "Hints, status bar",
    sample: "1,204 rows in 38 ms",
  },
  {
    token: "font-mono text-[13px]",
    use: "SQL and data cells",
    sample: "SELECT id, email FROM customers;",
  },
];

const radii = [
  { token: "rounded-sm", use: "Kbd, chips" },
  { token: "rounded-md", use: "Buttons, inputs" },
  { token: "rounded-lg", use: "Menus, popovers" },
  { token: "rounded-xl", use: "Cards, dialogs" },
];

const icons = [
  { name: "database", Icon: DatabaseIcon },
  { name: "server", Icon: ServerIcon },
  { name: "table", Icon: TableIcon },
  { name: "key", Icon: KeyRoundIcon },
  { name: "terminal", Icon: TerminalIcon },
  { name: "play", Icon: PlayIcon },
];

export function FoundationsSection(): React.JSX.Element {
  return (
    <GallerySection
      id="foundations"
      title="Foundations"
      description="Theme tokens from the shadcn preset plus success and warning. Always use the token classes."
    >
      <GalleryExample title="Color Roles" description="Each surface with its foreground.">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {colorPairs.map((pair) => (
            <div
              key={pair.name}
              className={cn(
                "flex h-20 flex-col justify-between rounded-lg border p-3",
                pair.surface,
                pair.text,
              )}
            >
              <span className="text-lg font-semibold">Aa</span>
              <span className="font-mono text-xs">{pair.name}</span>
            </div>
          ))}
        </div>
      </GalleryExample>
      <GalleryExample title="Status and Lines">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {statusColors.map((color) => (
            <div key={color.name} className="flex items-center gap-3">
              <span className={cn("size-8 shrink-0 rounded-md border", color.className)} />
              <div className="flex min-w-0 flex-col">
                <span className="font-mono text-xs">{color.name}</span>
                <span className="truncate text-xs text-muted-foreground">{color.use}</span>
              </div>
            </div>
          ))}
        </div>
      </GalleryExample>
      <GalleryExample
        title="Syntax"
        description="One Dark and One Light colors for the SQL editor and code viewers (syntax-* tokens)."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {syntaxColors.map((color) => (
            <div key={color.name} className="flex flex-col gap-0.5">
              <span className={cn("font-mono text-sm", color.className)}>{color.sample}</span>
              <span className="font-mono text-xs text-muted-foreground">{color.name}</span>
            </div>
          ))}
        </div>
      </GalleryExample>
      <GalleryExample
        title="Typography"
        description="Inter Variable for the interface, JetBrains Mono Variable for SQL and data."
      >
        <div className="flex flex-col divide-y">
          {typeScale.map((row) => (
            <div
              key={row.token}
              className="grid gap-1 py-3 md:grid-cols-[14rem_10rem_1fr] md:items-baseline"
            >
              <span className="font-mono text-xs text-muted-foreground">{row.token}</span>
              <span className="text-xs text-muted-foreground">{row.use}</span>
              <span className={cn("truncate", row.token)}>{row.sample}</span>
            </div>
          ))}
        </div>
      </GalleryExample>
      <div className="grid gap-6 md:grid-cols-2">
        <GalleryExample title="Radius">
          <div className="flex flex-wrap gap-4">
            {radii.map((radius) => (
              <div key={radius.token} className="flex flex-col items-center gap-2">
                <span
                  className={cn("size-14 border-2 border-primary bg-primary/10", radius.token)}
                />
                <span className="font-mono text-xs">{radius.token}</span>
                <span className="text-xs text-muted-foreground">{radius.use}</span>
              </div>
            ))}
          </div>
        </GalleryExample>
        <GalleryExample title="Icons" description="Lucide, 16px in controls, muted next to labels.">
          <div className="flex flex-wrap items-center gap-5">
            {icons.map(({ name, Icon }) => (
              <Icon key={name} className="size-4" />
            ))}
            {icons.map(({ name, Icon }) => (
              <Icon key={`muted-${name}`} className="size-4 text-muted-foreground" />
            ))}
          </div>
        </GalleryExample>
      </div>
    </GallerySection>
  );
}
