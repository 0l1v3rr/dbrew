import { TableIcon } from "lucide-react";
import { describe, expect, it } from "vitest";
import type { ForeignKey } from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import {
  columnBadges,
  type DiagramColumn,
  type DiagramTable,
  relationType,
  rowCount,
  searchTables,
  toDiagramTables,
  visibleTables,
} from "@/features/diagram/diagram-model.ts";

function tableNode(
  schema: string,
  name: string,
  columns: [string, SchemaNode["key"]][],
): SchemaNode {
  return {
    id: `${schema}.${name}`,
    label: name,
    kind: "table",
    icon: TableIcon,
    children: columns.map(([column, key]) => ({
      id: `${schema}.${name}.${column}`,
      label: column,
      kind: "column",
      detail: "bigint",
      key,
    })),
  };
}

function schemaNode(name: string, children: SchemaNode[]): SchemaNode {
  return { id: name, label: name, kind: "folder", children };
}

function key(overrides: Partial<ForeignKey> = {}): ForeignKey {
  return {
    table: "public.orders",
    columns: ["customer_id"],
    references: "public.customers",
    referencedColumns: ["id"],
    unique: false,
    nullable: false,
    ...overrides,
  };
}

function table(name: string, columns: string[]): DiagramTable {
  return {
    id: name,
    name,
    schema: null,
    rows: null,
    columns: columns.map((column) => ({
      name: column,
      type: "text",
      primary: column === "id",
      foreign: column.endsWith("_id"),
      unique: column === "id" || column === "email",
      indexed: column !== "body",
      nullable: false,
    })),
  };
}

const column: DiagramColumn = {
  name: "",
  type: "bigint",
  primary: false,
  foreign: false,
  unique: false,
  indexed: false,
  nullable: false,
};

function names(tables: DiagramTable[]): Record<string, string[]> {
  return Object.fromEntries(
    tables.map((entry) => [entry.name, entry.columns.map((column) => column.name)]),
  );
}

describe("toDiagramTables", () => {
  it("lists the tables of every schema with their columns, and no views", () => {
    const tables = toDiagramTables(
      [
        schemaNode("public", [
          tableNode("public", "orders", [["id", "primary"]]),
          schemaNode("Views", [{ id: "public.revenue", label: "revenue", kind: "view" }]),
        ]),
        schemaNode("audit", [tableNode("audit", "events", [["id", "primary"]])]),
      ],
      [],
      [],
    );

    const id = { ...column, name: "id", primary: true };
    expect(tables).toEqual([
      { id: "public.orders", name: "orders", schema: "public", rows: null, columns: [id] },
      { id: "audit.events", name: "events", schema: "audit", rows: null, columns: [id] },
    ]);
  });

  it("leaves out the schema name when every table is in the same schema", () => {
    const [orders] = toDiagramTables(
      [schemaNode("public", [tableNode("public", "orders", [["id", "primary"]])])],
      [],
      [],
    );

    expect(orders?.schema).toBeNull();
  });

  it("marks a primary key column that is also in a foreign key", () => {
    const [profiles] = toDiagramTables(
      [tableNode("public", "profiles", [["customer_id", "primary"]])],
      [key({ table: "public.profiles" })],
      [],
    );

    expect(profiles?.columns).toEqual([
      { ...column, name: "customer_id", primary: true, foreign: true },
    ]);
  });

  it("adds the row estimate and which columns take null, are unique or indexed", () => {
    const [customers] = toDiagramTables(
      [
        tableNode("public", "customers", [
          ["email", undefined],
          ["country", undefined],
          ["created_at", undefined],
        ]),
      ],
      [],
      [
        {
          table: "public.customers",
          rows: 1284,
          columns: [
            { name: "email", nullable: false, unique: true, indexed: true },
            { name: "country", nullable: true, unique: false, indexed: false },
          ],
        },
      ],
    );

    expect(customers?.rows).toBe(1284);
    expect(customers?.columns).toEqual([
      { ...column, name: "email", unique: true, indexed: true },
      { ...column, name: "country", nullable: true },
      { ...column, name: "created_at" },
    ]);
  });
});

describe("visibleTables", () => {
  const tables = [
    table("orders", ["id", "customer_id", "total"]),
    table("customers", ["id", "email", "country"]),
    table("notes", ["body"]),
  ];

  it("leaves out the hidden tables", () => {
    expect(names(visibleTables(tables, ["notes", "customers"], false))).toEqual({
      orders: ["id", "customer_id", "total"],
    });
  });

  it("keeps only the primary, foreign and unique keys in keys only mode", () => {
    expect(names(visibleTables(tables, [], true))).toEqual({
      orders: ["id", "customer_id"],
      customers: ["id", "email"],
      notes: [],
    });
  });
});

describe("searchTables", () => {
  const tables = [
    table("orders", ["id", "customer_id"]),
    table("customers", ["id", "email"]),
    table("notes", ["body"]),
  ];

  it.each([
    ["", { orders: ["id", "customer_id"], customers: ["id", "email"], notes: ["body"] }],
    ["ORDER", { orders: ["id", "customer_id"] }],
    ["email", { customers: ["email"] }],
    ["customer", { orders: ["customer_id"], customers: ["id", "email"] }],
    ["zzz", {}],
  ])("shows the tables and fields that match %j", (search, expected) => {
    expect(names(searchTables(tables, search))).toEqual(expected);
  });
});

describe("columnBadges", () => {
  it.each([
    [{ primary: true, unique: true, indexed: true }, ["PK"]],
    [{ primary: true, foreign: true, unique: true, indexed: true }, ["PK", "FK"]],
    [{ foreign: true, indexed: true }, ["FK", "IX"]],
    [{ foreign: true, unique: true, indexed: true }, ["FK", "UK"]],
    [{ unique: true, indexed: true }, ["UK"]],
    [{ indexed: true }, ["IX"]],
    [{ nullable: true }, []],
  ])("gives %j the badges %j", (flags, expected) => {
    expect(columnBadges({ ...column, ...flags })).toEqual(expected);
  });
});

describe("rowCount", () => {
  it.each([
    [null, null],
    [0, "~0 rows"],
    [1, "~1 row"],
    [950, "~950 rows"],
    [1284, "~1.3K rows"],
    [153_902, "~150K rows"],
    [2_400_000, "~2.4M rows"],
  ])("shows %j rows as %j", (rows, expected) => {
    expect(rowCount(rows)).toBe(expected);
  });
});

describe("relationType", () => {
  it.each([
    [key(), "Many to One, required"],
    [key({ nullable: true }), "Many to One, optional"],
    [key({ unique: true }), "One to One, required"],
  ])("names the relation of a foreign key", (relation, expected) => {
    expect(relationType(relation)).toBe(expected);
  });
});
