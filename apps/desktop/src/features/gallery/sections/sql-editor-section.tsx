import { DatabaseIcon, PlayIcon } from "lucide-react";
import { useRef, useState } from "react";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { CodeViewer } from "@/components/sql-editor/code-viewer.tsx";
import { SqlFilterInput } from "@/components/sql-editor/sql-filter-input.tsx";
import type { SqlTable } from "@/components/sql-editor/sql-completions.ts";
import { SqlDiffViewer } from "@/components/sql-editor/sql-diff-viewer.tsx";
import {
  SqlEditor,
  type SqlEditorHandle,
  type SqlLanguage,
} from "@/components/sql-editor/sql-editor.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { GalleryExample } from "@/features/gallery/gallery-example.tsx";
import { GallerySection } from "@/features/gallery/gallery-section.tsx";

const shopSchema: SqlTable[] = [
  {
    name: "customers",
    columns: [
      { name: "id", type: "bigint" },
      { name: "name", type: "text" },
      { name: "email", type: "text" },
      { name: "created_at", type: "timestamptz" },
    ],
  },
  {
    name: "orders",
    columns: [
      { name: "id", type: "bigint" },
      { name: "customer_id", type: "bigint" },
      { name: "status", type: "text" },
      { name: "total", type: "numeric(10,2)" },
      { name: "created_at", type: "timestamptz" },
    ],
  },
  {
    name: "order_items",
    columns: [
      { name: "id", type: "bigint" },
      { name: "order_id", type: "bigint" },
      { name: "product_id", type: "bigint" },
      { name: "quantity", type: "integer" },
      { name: "unit_price", type: "numeric(10,2)" },
    ],
  },
  {
    name: "products",
    columns: [
      { name: "id", type: "bigint" },
      { name: "name", type: "text" },
      { name: "price", type: "numeric(10,2)" },
      { name: "stock", type: "integer" },
      { name: "attributes", type: "jsonb" },
    ],
  },
];

const demoScript = `-- Revenue per customer in the last 30 days
SELECT c.id, c.name, sum(oi.quantity * oi.unit_price) AS revenue
FROM customers c
JOIN orders o ON o.customer_id = c.id
JOIN order_items oi ON oi.order_id = o.id
WHERE o.created_at > now() - interval '30 days'
GROUP BY c.id, c.name
ORDER BY revenue DESC
LIMIT 20;

-- Failed orders from yesterday
SELECT id, customer_id, total, status
FROM orders
WHERE status = 'failed'
  AND created_at::date = current_date - 1;

UPDATE products SET stock = stock - 1 WHERE id = 42;
`;

const dialects: { label: string; value: SqlLanguage }[] = [
  { label: "PostgreSQL", value: "pgsql" },
  { label: "MySQL", value: "mysql" },
  { label: "SQLite", value: "sql" },
];

const productAttributes = JSON.stringify(
  {
    color: "Midnight",
    sizes: ["S", "M", "L"],
    dimensions: { width: 42, height: 18, unit: "cm" },
    discontinued: false,
    supplier: null,
  },
  null,
  2,
);

const tableBefore = `CREATE TABLE orders (
  id bigint PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers (id),
  status text NOT NULL,
  total numeric(10,2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);`;

const tableAfter = `CREATE TABLE orders (
  id bigint PRIMARY KEY,
  customer_id bigint NOT NULL REFERENCES customers (id),
  status text NOT NULL DEFAULT 'pending',
  total numeric(12,2) NOT NULL,
  shipped_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);`;

const filterColumns = [
  { name: "id", insertText: "id", detail: "bigint" },
  { name: "status", insertText: "status", detail: "text" },
  { name: "total", insertText: "total", detail: "numeric(10,2)" },
  { name: "created_at", insertText: "created_at", detail: "timestamptz" },
];

function FilterInputExample(): React.JSX.Element {
  const [filter, setFilter] = useState("");
  const [applied, setApplied] = useState("");

  return (
    <div className="flex flex-col">
      <div className="flex h-9 items-center gap-2 border-b pl-3">
        <span className="font-mono text-xs font-medium text-muted-foreground">WHERE</span>
        <SqlFilterInput
          className="flex-1"
          aria-label="Filter rows"
          placeholder="id = 12 AND status = 'paid'"
          height={35}
          value={filter}
          columns={filterColumns}
          onChange={setFilter}
          onSubmit={setApplied}
        />
      </div>
      <div className="truncate px-3 py-1.5 font-mono text-xs text-muted-foreground">
        {applied === "" ? "No filter applied" : `Applied: ${applied}`}
      </div>
    </div>
  );
}

function QueryEditorExample(): React.JSX.Element {
  const editorRef = useRef<SqlEditorHandle>(null);
  const [dialect, setDialect] = useState<SqlLanguage>("pgsql");
  const [lastRun, setLastRun] = useState<string | null>(null);

  const handleRun = (statement: string): void => {
    const firstLine = statement.split("\n")[0] ?? statement;
    setLastRun(firstLine);
    toast.add({ title: "Query sent", description: firstLine, type: "success" });
  };

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-2 py-1.5">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                size="sm"
                onClick={() => {
                  editorRef.current?.run();
                  editorRef.current?.focus();
                }}
              />
            }
          >
            <PlayIcon data-icon="inline-start" />
            Run
          </TooltipTrigger>
          <TooltipContent>
            Run statement at cursor <Shortcut keys={["mod", "enter"]} />
          </TooltipContent>
        </Tooltip>
        <Select
          items={dialects}
          value={dialect}
          onValueChange={(value) => {
            if (value) {
              setDialect(value);
            }
          }}
        >
          <SelectTrigger size="sm" aria-label="SQL dialect">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {dialects.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          <DatabaseIcon className="size-3.5" />
          <span>shop</span>
          <EnvironmentBadge environment="development" />
        </div>
      </div>
      <SqlEditor
        ref={editorRef}
        className="h-80"
        language={dialect}
        defaultValue={demoScript}
        schema={shopSchema}
        onRun={handleRun}
      />
      <Separator />
      <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-muted-foreground">
        {lastRun ? (
          <span className="truncate font-mono">Last run: {lastRun}</span>
        ) : (
          <span className="flex items-center gap-1.5">
            Put the cursor in a statement and press <Shortcut keys={["mod", "enter"]} />
          </span>
        )}
      </div>
    </div>
  );
}

export function SqlEditorSection(): React.JSX.Element {
  return (
    <GallerySection
      id="sql-editor"
      title="SQL Editor"
      description="Monaco, bundled with the app. Runs the selection or the statement under the cursor, completes tables and columns, follows the theme."
    >
      <GalleryExample
        title="Query Editor"
        description="Type a table alias and a dot (o.) for column completions. In this gallery a run only shows a toast."
        className="overflow-hidden p-0"
      >
        <QueryEditorExample />
      </GalleryExample>
      <GalleryExample
        title="Filter Input"
        description="SqlFilterInput: one line of SQL for a WHERE condition. Completes column names, Enter applies."
        className="overflow-hidden p-0"
      >
        <FilterInputExample />
      </GalleryExample>
      <div className="grid gap-6 lg:grid-cols-2">
        <GalleryExample
          title="Code Viewer"
          description="Read-only, grows with its content. For JSON cells and generated SQL."
        >
          <CodeViewer value={productAttributes} language="json" aria-label="Product attributes" />
        </GalleryExample>
        <GalleryExample
          title="Diff Viewer"
          description="Read-only side-by-side diff, for pending changes and schema diffs."
          className="overflow-hidden p-0"
        >
          <SqlDiffViewer
            className="h-64"
            original={tableBefore}
            modified={tableAfter}
            language="pgsql"
          />
        </GalleryExample>
      </div>
    </GallerySection>
  );
}
