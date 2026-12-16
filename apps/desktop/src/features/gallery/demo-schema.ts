import {
  EyeIcon,
  FolderIcon,
  FunctionSquareIcon,
  HashIcon,
  KeyRoundIcon,
  LinkIcon,
  TableIcon,
  TypeIcon,
  CalendarIcon,
  ToggleLeftIcon,
  BracesIcon,
} from "lucide-react";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";

type DemoColumn = [
  name: string,
  type: string,
  kind: "pk" | "fk" | "number" | "text" | "date" | "bool" | "json",
];

const columnIcons = {
  pk: KeyRoundIcon,
  fk: LinkIcon,
  number: HashIcon,
  text: TypeIcon,
  date: CalendarIcon,
  bool: ToggleLeftIcon,
  json: BracesIcon,
};

function table(schema: string, name: string, columns: DemoColumn[]): TreeNode {
  return {
    id: `${schema}.${name}`,
    label: name,
    icon: TableIcon,
    children: columns.map(([column, type, kind]) => ({
      id: `${schema}.${name}.${column}`,
      label: column,
      detail: type,
      icon: columnIcons[kind],
    })),
  };
}

export const demoSchema: TreeNode[] = [
  {
    id: "public",
    label: "public",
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
        icon: FolderIcon,
        children: [{ id: "public.revenue_by_day", label: "revenue_by_day", icon: EyeIcon }],
      },
      {
        id: "public.functions",
        label: "Functions",
        icon: FolderIcon,
        children: [
          {
            id: "public.order_total",
            label: "order_total",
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
