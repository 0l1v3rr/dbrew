import { GridCellKind, type GridCell, type Theme } from "@glideapps/glide-data-grid";
import { isJsonText } from "@/components/data-grid/json-text.ts";
import type { CellValue, DataGridColumn } from "@/components/data-grid/types.ts";

export type CellStyles = {
  null: Partial<Theme>;
  edited: Partial<Theme>;
};

export type CellOptions = {
  editable: boolean;
  edited: boolean;
  inserted: boolean;
  styles: CellStyles;
};

const maxDisplayLength = 300;
const lineBreaks = /\s*[\r\n]+\s*/g;

export function displayValue(value: CellValue, column: DataGridColumn, inserted: boolean): string {
  if (value === null) {
    return inserted && column.hasDefault ? "default" : "NULL";
  }

  return value.slice(0, maxDisplayLength).replace(lineBreaks, " ");
}

export function toGridCell(
  value: CellValue,
  column: DataGridColumn,
  options: CellOptions,
): GridCell {
  return {
    kind: GridCellKind.Text,
    data: value ?? "",
    displayData: displayValue(value, column, options.inserted),
    // JSON opens in a dialog of its own.
    allowOverlay: column.type !== "json",
    readonly: !options.editable || column.readOnly === true,
    contentAlign: column.type === "number" ? "right" : undefined,
    themeOverride: {
      ...(value === null ? options.styles.null : undefined),
      ...(options.edited ? options.styles.edited : undefined),
    },
  };
}

export function isValidCellText(text: string, column: DataGridColumn): boolean {
  return column.type !== "json" || text === "" || isJsonText(text);
}

export function fromCellText(text: string, column: DataGridColumn): CellValue {
  const keepsEmpty = column.type === "text" && (!column.values || column.values.includes(""));
  return text === "" && !keepsEmpty ? null : text;
}
