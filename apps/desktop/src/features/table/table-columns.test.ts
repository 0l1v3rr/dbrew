import { describe, expect, it } from "vitest";
import type { TableColumn } from "@/bindings.gen.ts";
import {
  defaultColumnSettings,
  reconcileColumnSettings,
  shownColumns,
  toGridColumn,
} from "@/features/table/table-columns.ts";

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

const columns = [column("id", { primaryKey: true }), column("name"), column("email")];

describe("defaultColumnSettings", () => {
  it("shows every column and pins the primary key", () => {
    expect(defaultColumnSettings(columns)).toEqual([
      { id: "id", visible: true, pinned: true },
      { id: "name", visible: true, pinned: false },
      { id: "email", visible: true, pinned: false },
    ]);
  });
});

describe("reconcileColumnSettings", () => {
  it("uses the defaults when nothing was chosen yet", () => {
    expect(reconcileColumnSettings(null, columns)).toEqual(defaultColumnSettings(columns));
  });

  it("drops columns that are gone and adds new ones at the end", () => {
    const settings = [
      { id: "email", visible: false, pinned: false },
      { id: "dropped", visible: true, pinned: true },
      { id: "id", visible: true, pinned: true },
    ];

    expect(reconcileColumnSettings(settings, columns)).toEqual([
      { id: "email", visible: false, pinned: false },
      { id: "id", visible: true, pinned: true },
      { id: "name", visible: true, pinned: false },
    ]);
  });
});

describe("shownColumns", () => {
  it("puts pinned columns first and leaves hidden ones out", () => {
    const settings = [
      { id: "name", visible: true, pinned: false },
      { id: "email", visible: false, pinned: false },
      { id: "id", visible: true, pinned: true },
    ];

    expect(shownColumns(settings).map((setting) => setting.id)).toEqual(["id", "name"]);
  });
});

describe("toGridColumn", () => {
  it("marks a generated column as read-only", () => {
    expect(toGridColumn(column("total", { kind: "number", generated: true }))).toMatchObject({
      id: "total",
      type: "number",
      readOnly: true,
    });
  });

  it("marks a foreign key column", () => {
    expect(toGridColumn(column("customer_id", { foreignKey: true })).foreignKey).toBe(true);
  });

  it("shows a uuid column as uuid", () => {
    expect(toGridColumn(column("id", { dataType: "uuid", kind: "other" })).type).toBe("uuid");
  });

  it.each([
    ["date", "day"],
    ["DATE", "day"],
    ["timestamp with time zone", "dayTime"],
    ["datetime(6)", "dayTime"],
    ["time without time zone", undefined],
    ["interval", undefined],
    ["year", undefined],
  ])("picks the calendar of %s", (dataType, calendar) => {
    expect(toGridColumn(column("at", { dataType, kind: "date" })).calendar).toBe(calendar);
  });

  it("has no calendar for a text that is only called like a date", () => {
    expect(toGridColumn(column("at", { dataType: "date" })).calendar).toBeUndefined();
  });
});
