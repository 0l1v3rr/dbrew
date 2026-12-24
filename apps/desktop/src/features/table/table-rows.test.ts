import { describe, expect, it } from "vitest";
import type { TableColumn } from "@/bindings.gen.ts";
import {
  emptyPendingChanges,
  pendingChangesReducer,
} from "@/components/data-grid/pending-changes.ts";
import {
  addCondition,
  copyRows,
  describeKey,
  describeRows,
  emptyRow,
  isNewRow,
  toDataRows,
  toDeletes,
  toRowChanges,
  valueCondition,
} from "@/features/table/table-rows.ts";

function column(name: string, overrides: Partial<TableColumn> = {}): TableColumn {
  return {
    name,
    ident: name,
    dataType: "text",
    kind: "text",
    primaryKey: false,
    foreignKey: false,
    nullable: true,
    hasDefault: false,
    generated: false,
    ...overrides,
  };
}

const columns = [
  column("id", { primaryKey: true, hasDefault: true }),
  column("name"),
  column("slug", { generated: true }),
];

const rows = toDataRows(
  [
    { key: ["1"], values: ["1", "Ada", "ada"] },
    { key: ["2"], values: ["2", null, "none"] },
  ],
  ["id", "name", "slug"],
);

describe("toDataRows", () => {
  it("keys a row by its primary key", () => {
    expect(rows[0]).toEqual({ key: '["1"]', values: { id: "1", name: "Ada", slug: "ada" } });
  });

  it("keys a row without a primary key by its position", () => {
    expect(toDataRows([{ key: [], values: ["x"] }], ["name"])[0]?.key).toBe("row-0");
  });
});

describe("toRowChanges", () => {
  it("sends an edit as an update of the row's key", () => {
    const changes = pendingChangesReducer(emptyPendingChanges, {
      type: "edit",
      edits: [{ rowKey: '["1"]', columnId: "name", value: "Grace", original: "Ada" }],
    });

    expect(toRowChanges(changes, columns)).toEqual([
      { kind: "update", key: ["1"], values: { name: "Grace" } },
    ]);
  });

  it("sends a deleted row as a delete", () => {
    const changes = pendingChangesReducer(emptyPendingChanges, {
      type: "delete",
      rowKeys: ['["2"]'],
    });

    expect(toRowChanges(changes, columns)).toEqual([{ kind: "delete", key: ["2"] }]);
  });

  it("leaves empty and generated values out of an insert", () => {
    const changes = pendingChangesReducer(emptyPendingChanges, {
      type: "insert",
      rows: [{ key: "new-1", values: { id: null, name: "Linus", slug: "linus" } }],
    });

    expect(toRowChanges(changes, columns)).toEqual([{ kind: "insert", values: { name: "Linus" } }]);
  });
});

describe("toDeletes", () => {
  it("turns row keys into deletes", () => {
    expect(toDeletes(['["1"]', '["2"]'])).toEqual([
      { kind: "delete", key: ["1"] },
      { kind: "delete", key: ["2"] },
    ]);
  });
});

describe("describeKey", () => {
  it("names the key columns", () => {
    expect(describeKey('["7"]', columns)).toBe("id = 7");
  });
});

describe("emptyRow", () => {
  it("is a new row with every value empty", () => {
    const row = emptyRow(["id", "name"]);

    expect(isNewRow(row.key)).toBe(true);
    expect(row.values).toEqual({ id: null, name: null });
  });
});

describe("copyRows", () => {
  it("copies the values but not the key with a default or generated columns", () => {
    const [copy] = copyRows(rows, emptyPendingChanges, ['["1"]'], columns);

    expect(copy?.values).toEqual({ id: null, name: "Ada", slug: null });
  });

  it("places the copies below the last selected row, in order", () => {
    const copies = copyRows(rows, emptyPendingChanges, ['["2"]', '["1"]'], columns);

    expect(copies.map((copy) => copy.after)).toEqual(['["2"]', copies[0]?.key]);
    expect(copies.map((copy) => copy.values.name)).toEqual(["Ada", null]);
  });

  it("copies an unsaved edit", () => {
    const changes = pendingChangesReducer(emptyPendingChanges, {
      type: "edit",
      edits: [{ rowKey: '["1"]', columnId: "name", value: "Grace", original: "Ada" }],
    });

    expect(copyRows(rows, changes, ['["1"]'], columns)[0]?.values.name).toBe("Grace");
  });
});

describe("valueCondition", () => {
  it("quotes the value", () => {
    expect(valueCondition(column("name"), "O'Brien")).toBe("name = 'O''Brien'");
  });

  it("uses the quoted column name", () => {
    expect(valueCondition(column("Order", { ident: '"Order"' }), "1")).toBe("\"Order\" = '1'");
  });

  it("tests for NULL", () => {
    expect(valueCondition(column("name"), null)).toBe("name IS NULL");
  });
});

describe("addCondition", () => {
  it("is the condition when there is no filter", () => {
    expect(addCondition("  ", "id = '1'")).toBe("id = '1'");
  });

  it("joins an existing filter with AND", () => {
    expect(addCondition("a = 1 OR b = 2", "id = '1'")).toBe("(a = 1 OR b = 2) AND id = '1'");
  });
});

describe("describeRows", () => {
  const base = {
    offset: 0,
    count: 500,
    hasMore: true,
    estimatedRows: 1234,
    counted: null,
    filtered: false,
  };

  it("shows the estimate when there are more rows", () => {
    expect(describeRows(base)).toBe("1-500 of ~1,234");
  });

  it("does not use the table estimate for a filtered result", () => {
    expect(describeRows({ ...base, filtered: true })).toBe("1-500 of 500+");
  });

  it("shows an exact count instead of the estimate, also for a filtered result", () => {
    const counted = { ...base, counted: 1301 };

    expect([describeRows(counted), describeRows({ ...counted, filtered: true })]).toEqual([
      "1-500 of 1,301",
      "1-500 of 1,301",
    ]);
  });

  it("counts the rows when all of them fit", () => {
    expect(describeRows({ ...base, count: 42, hasMore: false })).toBe("42 rows");
  });

  it("says one row in the singular", () => {
    expect(describeRows({ ...base, count: 1, hasMore: false })).toBe("1 row");
  });

  it("knows the total on the last page", () => {
    expect(describeRows({ ...base, offset: 1000, count: 234, hasMore: false })).toBe(
      "1,001-1,234 of 1,234",
    );
  });

  it("says when a table is empty", () => {
    expect(describeRows({ ...base, count: 0, hasMore: false })).toBe("No rows");
  });
});
