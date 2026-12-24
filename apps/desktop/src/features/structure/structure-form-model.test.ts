import { describe, expect, it } from "vitest";
import type { SchemaNode } from "@/features/connections/types.ts";
import type { RelationSummary } from "@/features/structure/api.ts";
import {
  addColumnChange,
  addForeignKeyChange,
  addIndexChange,
  createTableChange,
  editColumnChange,
  editTableChange,
  emptyColumn,
  keyTargets,
  openedAfter,
  pairsFor,
  suggestName,
  type TableColumn,
  toColumnDraft,
} from "@/features/structure/structure-form-model.ts";

const orders: RelationSummary = {
  id: "public.orders",
  name: "orders",
  kind: "table",
  detail: null,
  rows: null,
  dataBytes: null,
  indexBytes: null,
  comment: "One row per checkout.",
  properties: [],
  canDrop: true,
  canTruncate: true,
  canAlter: true,
};

const note: TableColumn = {
  name: "note",
  dataType: "text",
  nullable: true,
  default: null,
  extra: null,
  comment: null,
  key: null,
  generated: false,
  values: null,
};

const id = { ...emptyColumn, id: 0, key: true, name: "id", dataType: "bigint" };

function column(name: string, primary = false): SchemaNode {
  return { id: name, label: name, kind: "column", key: primary ? "primary" : undefined };
}

const customers: SchemaNode = {
  id: "public.customers",
  label: "customers",
  kind: "table",
  children: [column("shop", true), column("id", true), column("email")],
};

describe("a new column", () => {
  it("is nothing until it has a name and a type", () => {
    const drafts = [
      { ...emptyColumn, name: "paid" },
      { ...emptyColumn, dataType: "boolean" },
      { ...emptyColumn, name: " ", dataType: "boolean" },
    ];

    expect(drafts.map((draft) => addColumnChange("t", draft))).toEqual([null, null, null]);
  });

  it("leaves out an empty default and comment", () => {
    const change = addColumnChange("t", { ...emptyColumn, name: "paid ", dataType: "boolean" });

    expect(change).toMatchObject({ column: { name: "paid", default: null, comment: null } });
  });

  it("has no default when the database numbers it", () => {
    const change = addColumnChange("t", {
      ...emptyColumn,
      name: "id",
      dataType: "bigint",
      default: "1",
      autoIncrement: true,
    });

    expect(change).toMatchObject({ column: { default: null, autoIncrement: true } });
  });
});

describe("an edited column", () => {
  it("is nothing while the draft says what the column is", () => {
    expect(editColumnChange("t", note, toColumnDraft(note))).toBeNull();
  });

  it("sends back what was not touched as the database wrote it", () => {
    const untyped = { ...note, dataType: "", default: " 'a' " };

    const change = editColumnChange("t", untyped, { ...toColumnDraft(untyped), name: "remark" });

    expect(change).toMatchObject({
      column: "note",
      to: { name: "remark", dataType: "", default: " 'a' " },
    });
  });

  it("drops a default that was cleared", () => {
    const draft = { ...note, default: "'a'" };

    const change = editColumnChange("t", draft, { ...toColumnDraft(draft), default: "" });

    expect(change).toMatchObject({ to: { default: null } });
  });
});

describe("a new table", () => {
  it("is nothing until the table and every column are named", () => {
    const unnamed = { ...emptyColumn, id: 1, key: false };

    expect([
      createTableChange("public", "", "", [id]),
      createTableChange("public", "t", "", [id, unnamed]),
      createTableChange("public", "t", "", []),
    ]).toEqual([null, null, null]);
  });

  it("makes the columns of the key NOT NULL", () => {
    const change = createTableChange("public", "t", "", [id]);

    expect(change).toMatchObject({
      columns: [{ name: "id", nullable: false }],
      primaryKey: ["id"],
    });
  });
});

describe("an edited table", () => {
  it("is nothing while name and comment are the same", () => {
    expect(editTableChange(orders, "orders", "One row per checkout.")).toBeNull();
  });

  it("removes a comment that was cleared", () => {
    expect(editTableChange(orders, "orders", "")).toMatchObject({ comment: null });
  });
});

describe("a new index", () => {
  it.each([
    ["no column", "index", "a", [null]],
    ["a column still to pick", "index", "a", ["id", null]],
    ["no name", "unique", " ", ["id"]],
  ] as const)("is nothing with %s", (_, kind, name, columns) => {
    expect(addIndexChange("t", kind, name, columns)).toBeNull();
  });

  it("needs no name as a primary key", () => {
    expect(addIndexChange("t", "primary", "", ["id"])).toMatchObject({
      index: { name: "", kind: "primary", columns: ["id"] },
    });
  });
});

describe("a new foreign key", () => {
  const [target] = keyTargets([customers]);

  it("offers the primary key of the table and keeps the columns that were picked", () => {
    const pairs = target && pairsFor(target, [{ column: "shop_id", references: "email" }]);

    expect(pairs).toEqual([
      { column: "shop_id", references: "shop" },
      { column: null, references: "id" },
    ]);
  });

  it("is nothing until every pair is picked", () => {
    const pairs = [
      { column: "shop_id", references: "shop" },
      { column: null, references: "id" },
    ];

    expect(addForeignKeyChange("t", target ?? null, "", pairs, "noAction", "noAction")).toBeNull();
  });

  it("names the schema of a table only when there are several", () => {
    const schemas = (["public", "audit"] as const).map((name): SchemaNode => ({
      id: name,
      label: name,
      kind: "schema",
      children: [customers],
    }));

    expect([
      keyTargets(schemas.slice(0, 1)).map((entry) => entry.label),
      keyTargets(schemas).map((entry) => entry.label),
    ]).toEqual([["customers"], ["public.customers", "audit.customers"]]);
  });
});

describe("suggestName", () => {
  it("joins the table, the columns and the suffix, and waits for a column", () => {
    expect([
      suggestName("orders", ["day", null, "status"], "idx"),
      suggestName("orders", [null], "fkey"),
    ]).toEqual(["orders_day_status_idx", ""]);
  });
});

describe("openedAfter", () => {
  it("opens a new table, and a renamed one only when it was open", () => {
    const created = createTableChange("public", "t", "", [id]);
    const renamed = editTableChange(orders, "sales", "");

    expect([
      created && openedAfter(created, null),
      renamed && openedAfter(renamed, "public.orders"),
      renamed && openedAfter(renamed, null),
    ]).toEqual(["t", "sales", null]);
  });
});
