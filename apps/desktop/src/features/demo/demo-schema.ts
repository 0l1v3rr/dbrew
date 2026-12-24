import { EyeIcon, FolderIcon, FunctionSquareIcon, TableIcon } from "lucide-react";
import type { ColumnKey, ForeignKey, TableDetails_Serialize } from "@/bindings.gen.ts";
import { dataIcons, keyIcons } from "@/features/connections/schema-icons.ts";
import type { SchemaNode } from "@/features/connections/types.ts";

type DemoColumn = [
  name: string,
  type: string,
  kind: "pk" | "fk" | "number" | "text" | "date" | "bool" | "json",
];

const columnIcons = { ...dataIcons, pk: keyIcons.primary, fk: keyIcons.foreign };
const columnKeys: Partial<Record<DemoColumn[2], ColumnKey>> = { pk: "primary", fk: "foreign" };

function table(schema: string, name: string, columns: DemoColumn[]): SchemaNode {
  return {
    id: `${schema}.${name}`,
    label: name,
    kind: "table",
    icon: TableIcon,
    children: columns.map(([column, type, kind]) => ({
      id: `${schema}.${name}.${column}`,
      label: column,
      kind: "column",
      detail: type,
      key: columnKeys[kind],
      data: kind === "pk" || kind === "fk" ? "other" : kind,
      icon: columnIcons[kind],
    })),
  };
}

export const demoSchema: SchemaNode[] = [
  {
    id: "public",
    label: "public",
    kind: "schema",
    icon: FolderIcon,
    children: [
      table("public", "customers", [
        ["id", "uuid", "pk"],
        ["email", "text", "text"],
        ["name", "text", "text"],
        ["country", "char(2)", "text"],
        ["created_at", "timestamptz", "date"],
      ]),
      table("public", "orders", [
        ["id", "uuid", "pk"],
        ["customer_id", "uuid", "fk"],
        ["status", "order_status", "text"],
        ["total", "numeric(12,2)", "number"],
        ["paid", "bool", "bool"],
        ["metadata", "jsonb", "json"],
        ["created_at", "timestamptz", "date"],
      ]),
      table("public", "order_items", [
        ["id", "int8", "pk"],
        ["order_id", "uuid", "fk"],
        ["product_id", "int8", "fk"],
        ["quantity", "int4", "number"],
        ["unit_price", "numeric(12,2)", "number"],
      ]),
      table("public", "products", [
        ["id", "int8", "pk"],
        ["sku", "text", "text"],
        ["name", "text", "text"],
        ["price", "numeric(12,2)", "number"],
        ["active", "bool", "bool"],
      ]),
      {
        id: "public.views",
        label: "Views",
        kind: "folder",
        icon: FolderIcon,
        children: [
          { id: "public.revenue_by_day", label: "revenue_by_day", kind: "view", icon: EyeIcon },
        ],
      },
      {
        id: "public.functions",
        label: "Functions",
        kind: "folder",
        icon: FolderIcon,
        children: [
          {
            id: "public.order_total",
            label: "order_total",
            kind: "function",
            detail: "numeric",
            icon: FunctionSquareIcon,
          },
        ],
      },
    ],
  },
  {
    id: "audit",
    label: "audit",
    kind: "schema",
    icon: FolderIcon,
    children: [
      table("audit", "events", [
        ["id", "int8", "pk"],
        ["actor", "text", "text"],
        ["payload", "jsonb", "json"],
        ["at", "timestamptz", "date"],
      ]),
    ],
  },
];

function demoKey(table: string, column: string, references: string, nullable = false): ForeignKey {
  return {
    table: `public.${table}`,
    columns: [column],
    references: `public.${references}`,
    referencedColumns: ["id"],
    unique: false,
    nullable,
  };
}

export const demoForeignKeys: ForeignKey[] = [
  demoKey("orders", "customer_id", "customers"),
  demoKey("order_items", "order_id", "orders"),
  demoKey("order_items", "product_id", "products", true),
];

type DemoFlag = "unique" | "indexed" | "nullable";

const demoFlags: Record<string, [rows: number, flags: Record<string, DemoFlag[]>]> = {
  "public.customers": [1284, { email: ["unique"], country: ["nullable"], created_at: ["indexed"] }],
  "public.orders": [
    48_210,
    { customer_id: ["indexed"], status: ["indexed"], metadata: ["nullable"] },
  ],
  "public.order_items": [153_902, { order_id: ["indexed"], product_id: ["indexed", "nullable"] }],
  "public.products": [312, { sku: ["unique"] }],
  "audit.events": [2_400_000, { at: ["indexed"] }],
};

function demoTables(nodes: readonly SchemaNode[]): SchemaNode[] {
  return nodes.flatMap((node) =>
    node.kind === "table" ? [node] : demoTables(node.children ?? []),
  );
}

export const demoTableDetails: TableDetails_Serialize[] = demoTables(demoSchema).map((node) => {
  const [rows, flags] = demoFlags[node.id] ?? [0, {}];
  return {
    table: node.id,
    rows,
    columns: (node.children ?? []).map((column) => {
      const own = flags[column.label] ?? [];
      const primary = column.key === "primary";
      return {
        name: column.label,
        nullable: own.includes("nullable"),
        unique: primary || own.includes("unique"),
        indexed: primary || own.includes("unique") || own.includes("indexed"),
      };
    }),
  };
});
