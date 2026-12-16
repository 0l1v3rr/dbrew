import { GridCellKind, type EditableGridCell } from "@glideapps/glide-data-grid";
import { describe, expect, it } from "vitest";
import {
  fromEditedCell,
  isValidCellText,
  toGridCell,
  type CellOptions,
} from "@/components/data-grid/grid-cell.ts";
import type { ColumnType, DataGridColumn } from "@/components/data-grid/types.ts";

const options: CellOptions = {
  editable: true,
  edited: false,
  styles: { null: { textDark: "gray" }, edited: { bgCell: "yellow" } },
};

function column(type: ColumnType): DataGridColumn {
  return { id: "value", title: "value", type };
}

function textCell(data: string): EditableGridCell {
  return { kind: GridCellKind.Text, data, displayData: data, allowOverlay: true };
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

  it("right-aligns numbers", () => {
    const cell = toGridCell(42.5, column("number"), options);

    expect(cell).toMatchObject({ displayData: "42.5", contentAlign: "right" });
  });

  it("shows JSON on one line but keeps the original text for editing", () => {
    const text = '{\n  "source": "web"\n}';

    const cell = toGridCell(text, column("json"), options);

    expect(cell).toMatchObject({ displayData: '{"source":"web"}', data: text });
  });

  it("renders booleans as checkboxes", () => {
    const cell = toGridCell(true, column("boolean"), options);

    expect(cell).toMatchObject({ kind: GridCellKind.Boolean, data: true });
  });

  it("tints edited cells", () => {
    const cell = toGridCell("Ada", column("text"), { ...options, edited: true });

    expect(cell.themeOverride).toEqual({ bgCell: "yellow" });
  });

  it("makes cells read-only when the grid is not editable", () => {
    const cell = toGridCell("Ada", column("text"), { ...options, editable: false });

    expect(cell).toMatchObject({ readonly: true });
  });
});

describe("fromEditedCell", () => {
  it.each([
    ["12.50", 12.5],
    ["-3", -3],
    ["", null],
  ])("turns %j in a number column into %j", (text, expected) => {
    expect(fromEditedCell(textCell(text), column("number"))).toBe(expected);
  });

  it("rejects text that is not a number in a number column", () => {
    expect(fromEditedCell(textCell("abc"), column("number"))).toBeUndefined();
  });

  it("keeps text as typed in a text column", () => {
    expect(fromEditedCell(textCell(" Ada "), column("text"))).toBe(" Ada ");
  });

  it("reads a cleared checkbox as NULL", () => {
    const cell: EditableGridCell = { kind: GridCellKind.Boolean, data: null, allowOverlay: false };

    expect(fromEditedCell(cell, column("boolean"))).toBeNull();
  });
});

describe("isValidCellText", () => {
  it.each([
    ["number", "1e3", true],
    ["number", "1,5", false],
    ["json", '{"a":1}', true],
    ["json", "{a:1}", false],
    ["text", "anything", true],
  ] satisfies [ColumnType, string, boolean][])("checks %s input %j", (type, text, expected) => {
    expect(isValidCellText(text, column(type))).toBe(expected);
  });
});
