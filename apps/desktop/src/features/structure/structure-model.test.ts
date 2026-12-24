import { describe, expect, it } from "vitest";
import type { SchemaNode } from "@/features/connections/types.ts";
import type { RelationSummary } from "@/features/structure/api.ts";
import {
  type ChangeRequest,
  describeChange,
  formatBytes,
  formatRows,
  listRelations,
  locationOf,
  nextSort,
  propertyLabels,
  shortType,
  toStructureChange,
  totalBytes,
} from "@/features/structure/structure-model.ts";

function relation(name: string, values: Partial<RelationSummary> = {}): RelationSummary {
  return {
    id: `public.${name}`,
    name,
    kind: "table",
    detail: null,
    rows: null,
    dataBytes: null,
    indexBytes: null,
    comment: null,
    properties: [],
    canDrop: true,
    canTruncate: true,
    canAlter: true,
    ...values,
  };
}

const orders: SchemaNode = { id: "public.orders", label: "orders", kind: "table" };
const revenue: SchemaNode = { id: "public.revenue", label: "revenue", kind: "view" };
const views: SchemaNode = {
  id: "public/views",
  label: "Views",
  kind: "folder",
  children: [revenue],
};
const total: SchemaNode = { id: "public.total()", label: "total", kind: "function" };
const tree: SchemaNode[] = [
  { id: "audit", label: "audit", kind: "schema" },
  { id: "public", label: "public", kind: "schema", children: [orders, views, total] },
];

function names(relations: readonly RelationSummary[]): string[] {
  return relations.map((entry) => entry.name);
}

describe("locationOf", () => {
  it.each([
    [
      "a schema",
      tree[1],
      { schemaId: "public", tableId: null, section: "relations", itemId: null },
    ],
    [
      "a table",
      orders,
      { schemaId: "public", tableId: "public.orders", section: "relations", itemId: null },
    ],
    [
      "a view in a folder",
      revenue,
      { schemaId: "public", tableId: "public.revenue", section: "relations", itemId: null },
    ],
    [
      "the source of a function",
      total,
      { schemaId: "public", tableId: null, section: "functions", itemId: "public.total()" },
    ],
  ])("leads to %s", (_, node, location) => {
    expect(node && locationOf(tree, node)).toEqual(location);
  });
});

describe("listRelations", () => {
  const relations = [
    relation("orders", { rows: 48_210, dataBytes: 9000, indexBytes: 1000 }),
    relation("customers", { rows: 1284, dataBytes: 500, comment: "Everyone who signed up." }),
    relation("revenue", { kind: "view" }),
  ];

  it("finds the search text in names and comments", () => {
    const byName = listRelations(relations, " ORD ", { key: "name", descending: false });
    const byComment = listRelations(relations, "signed", { key: "name", descending: false });

    expect([names(byName), names(byComment)]).toEqual([["orders"], ["customers"]]);
  });

  it.each([
    ["name", false, ["customers", "orders", "revenue"]],
    ["name", true, ["revenue", "orders", "customers"]],
    ["rows", true, ["orders", "customers", "revenue"]],
    ["rows", false, ["customers", "orders", "revenue"]],
    ["totalBytes", true, ["orders", "customers", "revenue"]],
    ["indexBytes", false, ["orders", "customers", "revenue"]],
  ] as const)(
    "sorts by %s (descending %s) with what is unknown last",
    (key, descending, expected) => {
      expect(names(listRelations(relations, "", { key, descending }))).toEqual(expected);
    },
  );
});

describe("nextSort", () => {
  it("starts names upwards and numbers downwards, then turns around", () => {
    const start = { key: "name", descending: false } as const;

    const rows = nextSort(start, "rows");

    expect([rows, nextSort(rows, "rows"), nextSort(rows, "name")]).toEqual([
      { key: "rows", descending: true },
      { key: "rows", descending: false },
      { key: "name", descending: false },
    ]);
  });
});

describe("propertyLabels", () => {
  it("lists every label once, in the order they appear", () => {
    const labels = propertyLabels([
      relation("a", { properties: [{ label: "Owner", value: "shop" }] }),
      relation("b", {
        properties: [
          { label: "Owner", value: "shop" },
          { label: "Tablespace", value: "fast" },
        ],
      }),
    ]);

    expect(labels).toEqual(["Owner", "Tablespace"]);
  });
});

describe("sizes and rows", () => {
  it.each([
    [0, "0 B"],
    [1023, "1023 B"],
    [1024, "1.0 KB"],
    [43_520, "42.5 KB"],
    [273_306, "267 KB"],
    [150 * 1024 * 1024, "150 MB"],
    [3.5 * 1024 ** 3, "3.5 GB"],
  ])("writes %d bytes as %s", (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text);
  });

  it("adds data and indexes, and knows no total without either", () => {
    const totals = [
      totalBytes(relation("a", { dataBytes: 10, indexBytes: 5 })),
      totalBytes(relation("b", { dataBytes: 10 })),
      totalBytes(relation("c")),
    ];

    expect(totals).toEqual([15, 10, null]);
  });

  it("leaves the listed values out of a type", () => {
    expect([shortType("enum('a','b')", ["a", "b"]), shortType("varchar(20)", null)]).toEqual([
      "enum",
      "varchar(20)",
    ]);
  });

  it("marks a row count as an estimate", () => {
    expect(formatRows(48_210.4)).toBe("~48,210");
  });
});

describe("a change", () => {
  const orders = relation("orders", { rows: 48_210 });
  const items = relation("order_items");
  const revenue = relation("revenue", { kind: "view" });

  it.each<[string, ChangeRequest, object]>([
    [
      "a drop",
      { kind: "drop", relations: [orders, revenue] },
      { kind: "drop", relations: ["public.orders", "public.revenue"], cascade: true },
    ],
    [
      "a truncate",
      { kind: "truncate", relations: [orders] },
      { kind: "truncate", tables: ["public.orders"], cascade: true, restartIdentity: false },
    ],
    [
      "dropped columns",
      { kind: "dropColumns", table: orders, columns: ["note"] },
      { kind: "dropColumns", table: "public.orders", columns: ["note"], cascade: true },
    ],
  ])("names what %s is about by id", (_, request, change) => {
    expect(toStructureChange(request, { cascade: true, restartIdentity: false })).toEqual(change);
  });

  it.each<[ChangeRequest, string, string, string | null]>([
    [{ kind: "drop", relations: [orders] }, "Drop orders", "Drop Table", "orders"],
    [{ kind: "drop", relations: [revenue] }, "Drop revenue", "Drop View", "revenue"],
    [{ kind: "drop", relations: [orders, items] }, "Drop 2 Tables", "Drop Tables", null],
    [
      { kind: "drop", relations: [orders, revenue] },
      "Drop 2 Tables and Views",
      "Drop Tables and Views",
      null,
    ],
    [{ kind: "truncate", relations: [orders] }, "Truncate orders", "Truncate Table", "orders"],
    [
      { kind: "truncate", relations: [orders, items] },
      "Truncate 2 Tables",
      "Truncate Tables",
      null,
    ],
    [{ kind: "dropColumns", table: orders, columns: ["note"] }, "Drop note", "Drop Column", "note"],
    [
      { kind: "dropColumns", table: orders, columns: ["note", "status"] },
      "Drop 2 Columns",
      "Drop Columns",
      null,
    ],
  ])("is titled %#", (request, title, actionLabel, confirmText) => {
    expect(describeChange(request)).toMatchObject({ title, actionLabel, confirmText });
  });

  it("says how many rows go, or that all of them do", () => {
    const descriptions = [
      describeChange({ kind: "drop", relations: [orders] }).description,
      describeChange({ kind: "truncate", relations: [orders] }).description,
      describeChange({ kind: "truncate", relations: [items] }).description,
    ];

    expect(descriptions).toEqual([
      "This deletes the table orders and its ~48,210 rows.",
      "This deletes all ~48,210 rows of orders. The table itself stays.",
      "This deletes every row of order_items. The table itself stays.",
    ]);
  });
});
