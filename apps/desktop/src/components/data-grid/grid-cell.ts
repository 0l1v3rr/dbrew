import { GridCellKind, type GridCell, type Theme } from "@glideapps/glide-data-grid";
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

export function formatJson(text: string, indent?: number): string {
  try {
    const parsed: unknown = JSON.parse(text);
    return JSON.stringify(parsed, null, indent);
  } catch {
    return text;
  }
}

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
    allowOverlay: true,
    readonly: !options.editable || column.readOnly === true,
    contentAlign: column.type === "number" ? "right" : undefined,
    themeOverride: {
      ...(value === null ? options.styles.null : undefined),
      ...(options.edited ? options.styles.edited : undefined),
    },
  };
}

export function isValidCellText(text: string, column: DataGridColumn): boolean {
  if (column.type !== "json" || text === "") {
    return true;
  }

  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export function fromCellText(text: string, column: DataGridColumn): CellValue {
  return text === "" && column.type !== "text" ? null : text;
}
