import { describe, expect, it } from "vitest";
import type { ForeignKey } from "@/bindings.gen.ts";
import { type LayoutBox, layoutTables } from "@/features/diagram/diagram-layout.ts";
import { TABLE_WIDTH } from "@/features/diagram/diagram-scene.ts";

function key(table: string, references: string): ForeignKey {
  return {
    table,
    columns: [`${references}_id`],
    references,
    referencedColumns: ["id"],
    unique: false,
    nullable: false,
  };
}

function boxes(...ids: string[]): LayoutBox[] {
  return ids.map((id, index) => ({ id, height: 100 + index * 30 }));
}

function overlaps(tables: LayoutBox[], keys: ForeignKey[]): string[] {
  const positions = layoutTables(tables, keys);
  const placed = tables.map((table) => ({ ...table, ...positions.get(table.id) }));
  return placed.flatMap((a, index) =>
    placed
      .slice(index + 1)
      .filter(
        (b) =>
          a.x !== undefined &&
          a.y !== undefined &&
          b.x !== undefined &&
          b.y !== undefined &&
          a.x < b.x + TABLE_WIDTH &&
          b.x < a.x + TABLE_WIDTH &&
          a.y < b.y + b.height &&
          b.y < a.y + a.height,
      )
      .map((b) => `${a.id} and ${b.id}`),
  );
}

describe("layoutTables", () => {
  it("puts a table right of the tables it references", () => {
    const positions = layoutTables(boxes("order_items", "orders", "customers"), [
      key("order_items", "orders"),
      key("orders", "customers"),
    ]);

    const x = (id: string): number => positions.get(id)?.x ?? NaN;
    expect(x("customers")).toBeLessThan(x("orders"));
    expect(x("orders")).toBeLessThan(x("order_items"));
  });

  it("puts a table that is only referenced right before its first user", () => {
    const positions = layoutTables(boxes("customers", "orders", "order_items", "products"), [
      key("orders", "customers"),
      key("order_items", "orders"),
      key("order_items", "products"),
    ]);

    expect(positions.get("products")?.x).toBe(positions.get("orders")?.x);
  });

  it("puts the tables without relations below the related ones", () => {
    const positions = layoutTables(boxes("orders", "customers", "settings", "jobs"), [
      key("orders", "customers"),
    ]);

    const y = (id: string): number => positions.get(id)?.y ?? NaN;
    expect(Math.min(y("settings"), y("jobs"))).toBeGreaterThan(
      Math.max(y("orders") + 100, y("customers") + 130),
    );
  });

  it("places every table, also in a cycle and with a key to itself", () => {
    const tables = boxes("a", "b", "c");

    const positions = layoutTables(tables, [key("a", "b"), key("b", "a"), key("c", "c")]);

    expect([...positions.keys()].sort()).toEqual(["a", "b", "c"]);
  });

  it("never lets two tables overlap", () => {
    const ids = Array.from({ length: 40 }, (_, index) => `t${String(index)}`);
    const keys = ids.flatMap((id, index) =>
      index % 5 === 0 ? [] : [key(id, `t${String(Math.floor(index / 3))}`)],
    );

    expect(overlaps(boxes(...ids), keys)).toEqual([]);
  });

  it("ignores a key to a table that is not shown", () => {
    const positions = layoutTables(boxes("orders"), [key("orders", "customers")]);

    expect(positions.get("orders")).toEqual({ x: 0, y: 0 });
  });
});
