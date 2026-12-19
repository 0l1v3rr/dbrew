import { describe, expect, it } from "vitest";
import type { ForeignKey } from "@/bindings.gen.ts";
import type { DiagramTable } from "@/features/diagram/diagram-model.ts";
import {
  buildScene,
  HEADER_HEIGHT,
  highlightFor,
  hitTest,
  ROW_HEIGHT,
  sceneBounds,
  TABLE_WIDTH,
  tableHeight,
} from "@/features/diagram/diagram-scene.ts";
import type { Point } from "@/features/diagram/viewport.ts";

function table(name: string, columns: string[]): DiagramTable {
  return {
    id: name,
    name,
    schema: null,
    rows: null,
    columns: columns.map((column) => ({
      name: column,
      type: "bigint",
      primary: column === "id",
      foreign: column.endsWith("_id"),
      unique: column === "id",
      indexed: column === "id",
      nullable: false,
    })),
  };
}

const customers = table("customers", ["id", "email"]);
const orders = table("orders", ["id", "customer_id"]);
const key: ForeignKey = {
  table: "orders",
  columns: ["customer_id"],
  references: "customers",
  referencedColumns: ["id"],
  unique: false,
  nullable: false,
};

function scene(
  positions: Record<string, Point>,
  tables = [customers, orders],
): ReturnType<typeof buildScene> {
  return buildScene(tables, (id) => positions[id], [key]);
}

const sideBySide = { customers: { x: 0, y: 0 }, orders: { x: 400, y: 100 } };
const firstRow = HEADER_HEIGHT + ROW_HEIGHT / 2;

describe("buildScene", () => {
  it("draws a key from its column to the referenced column, on the facing sides", () => {
    const [edge] = scene(sideBySide).edges;

    expect(edge?.from).toEqual({ x: 400, y: 100 + firstRow + ROW_HEIGHT, side: -1 });
    expect(edge?.to).toEqual({ x: TABLE_WIDTH, y: firstRow, side: 1 });
  });

  it("leaves both tables on the right when one is above the other", () => {
    const [edge] = scene({ customers: { x: 0, y: 0 }, orders: { x: 60, y: 300 } }).edges;

    expect([edge?.from.side, edge?.to.side]).toEqual([1, 1]);
  });

  it("ends at the table header when the column is not shown", () => {
    const [edge] = scene(sideBySide, [customers, { ...orders, columns: [] }]).edges;

    expect(edge?.from.y).toBe(100 + HEADER_HEIGHT / 2);
  });

  it("draws no key to a table that is not shown", () => {
    expect(scene(sideBySide, [orders]).edges).toEqual([]);
  });

  it("puts the raised table on top", () => {
    const raised = buildScene([customers, orders], () => ({ x: 0, y: 0 }), [], "customers");

    expect(raised.tables.map((entry) => entry.table.id)).toEqual(["orders", "customers"]);
  });
});

describe("sceneBounds", () => {
  it("covers every table", () => {
    expect(sceneBounds(scene(sideBySide).tables)).toEqual({
      x: 0,
      y: 0,
      width: 400 + TABLE_WIDTH,
      height: 100 + tableHeight(2),
    });
  });

  it("is nothing without tables", () => {
    expect(sceneBounds([])).toBeNull();
  });
});

describe("hitTest", () => {
  it.each([
    ["a column", { x: 450, y: 100 + firstRow + ROW_HEIGHT }, "customer_id"],
    ["the header", { x: 450, y: 110 }, null],
  ])("finds %s of a table", (_, point, column) => {
    expect(hitTest(scene(sideBySide), point, 0)).toEqual({
      kind: "table",
      tableId: "orders",
      column,
    });
  });

  it("finds a line near the pointer, and nothing far from it", () => {
    const near = { x: TABLE_WIDTH + 10, y: firstRow + 3 };

    expect(hitTest(scene(sideBySide), near, 6)).toEqual({ kind: "edge", index: 0, at: near });
    expect(hitTest(scene(sideBySide), { x: 330, y: 400 }, 6)).toBeNull();
  });
});

describe("highlightFor", () => {
  it.each([
    ["the line", { kind: "edge", index: 0, at: { x: 0, y: 0 } } as const],
    ["the foreign key", { kind: "table", tableId: "orders", column: "customer_id" } as const],
    ["the referenced key", { kind: "table", tableId: "customers", column: "id" } as const],
    ["a table header", { kind: "table", tableId: "customers", column: null } as const],
  ])("lights up the relation and both of its columns when %s is hovered", (_, hover) => {
    const highlight = highlightFor(scene(sideBySide), hover);

    expect([...highlight.edges]).toEqual([0]);
    expect([...highlight.columns]).toEqual(["orders\ncustomer_id", "customers\nid"]);
  });

  it("lights up nothing for a column without a relation", () => {
    const highlight = highlightFor(scene(sideBySide), {
      kind: "table",
      tableId: "customers",
      column: "email",
    });

    expect(highlight.edges.size).toBe(0);
  });
});
