import { describe, expect, it } from "vitest";
import {
  fromCellText,
  isValidCellText,
  toGridCell,
  type CellOptions,
} from "@/components/data-grid/grid-cell.ts";
import type { ColumnType, DataGridColumn } from "@/components/data-grid/types.ts";

const options: CellOptions = {
  editable: true,
  edited: false,
  inserted: false,
  styles: { null: { textDark: "gray" }, edited: { bgCell: "yellow" } },
};

function column(type: ColumnType): DataGridColumn {
  return { id: "value", title: "value", type };
}

describe("toGridCell", () => {
  it("shows NULL in the null style", () => {
    const cell = toGridCell(null, column("text"), options);

    expect(cell).toMatchObject({
      displayData: "NULL",
      data: "",
      themeOverride: { textDark: "gray" },
    });
  });

  it("shows that an empty cell of a new row gets the column default", () => {
    const cell = toGridCell(
      null,
      { ...column("number"), hasDefault: true },
      { ...options, inserted: true },
    );

    expect(cell).toMatchObject({ displayData: "default" });
  });

  it("right-aligns numbers and keeps them as the text the database sent", () => {
    const cell = toGridCell("12345678901234567890.10", column("number"), options);

    expect(cell).toMatchObject({ data: "12345678901234567890.10", contentAlign: "right" });
  });

  it("shows multi-line text on one line but keeps the original for editing", () => {
    const text = '{\n  "source": "web"\n}';

    const cell = toGridCell(text, column("json"), options);

    expect(cell).toMatchObject({ displayData: '{ "source": "web" }', data: text });
  });

  it("shows booleans as text", () => {
    const cell = toGridCell("true", column("boolean"), options);

    expect(cell).toMatchObject({ displayData: "true" });
  });

  it("tints edited cells", () => {
    const cell = toGridCell("Ada", column("text"), { ...options, edited: true });

    expect(cell.themeOverride).toEqual({ bgCell: "yellow" });
  });

  it("makes cells read-only when the grid is not editable", () => {
    const cell = toGridCell("Ada", column("text"), { ...options, editable: false });

    expect(cell).toMatchObject({ readonly: true });
  });

  it("makes the cells of a read-only column read-only", () => {
    const cell = toGridCell("Ada", { ...column("text"), readOnly: true }, options);

    expect(cell).toMatchObject({ readonly: true });
  });
});

describe("fromCellText", () => {
  it("reads an empty text as NULL for a column that lists its values", () => {
    expect(fromCellText("", { ...column("text"), values: ["sad", "ok"] })).toBeNull();
  });

  it("keeps text as typed", () => {
    expect(fromCellText(" 12.50 ", column("number"))).toBe(" 12.50 ");
  });

  it("keeps an empty string in a text column", () => {
    expect(fromCellText("", column("text"))).toBe("");
  });

  it.each(["number", "boolean", "json", "datetime", "uuid"] satisfies ColumnType[])(
    "reads an empty %s cell as NULL",
    (type) => {
      expect(fromCellText("", column(type))).toBeNull();
    },
  );
});

describe("isValidCellText", () => {
  it.each([
    ["json", '{"a":1}', true],
    ["json", "{a:1}", false],
    ["json", "", true],
    ["number", "not checked here", true],
    ["text", "anything", true],
  ] satisfies [ColumnType, string, boolean][])("checks %s input %j", (type, text, expected) => {
    expect(isValidCellText(text, column(type))).toBe(expected);
  });
});
