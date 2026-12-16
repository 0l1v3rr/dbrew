import {
  GridCellKind,
  type EditableGridCell,
  type GridCell,
  type Theme,
} from "@glideapps/glide-data-grid";
import type { CellValue, DataGridColumn } from "@/components/data-grid/types.ts";

export type CellStyles = {
  null: Partial<Theme>;
  edited: Partial<Theme>;
};

export type CellOptions = {
  editable: boolean;
  edited: boolean;
  styles: CellStyles;
};

const numericPattern = /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/;

export function formatJson(text: string, indent?: number): string {
  try {
    const parsed: unknown = JSON.parse(text);
    return JSON.stringify(parsed, null, indent);
  } catch {
    return text;
  }
}

export function displayValue(value: CellValue, column: DataGridColumn): string {
  if (value === null) {
    return "NULL";
  }

  if (column.type === "json" && typeof value === "string") {
    return formatJson(value);
  }

  return String(value);
}

export function toGridCell(
  value: CellValue,
  column: DataGridColumn,
  options: CellOptions,
): GridCell {
  const themeOverride = {
    ...(value === null ? options.styles.null : undefined),
    ...(options.edited ? options.styles.edited : undefined),
  };

  if (column.type === "boolean") {
    return {
      kind: GridCellKind.Boolean,
      data: typeof value === "boolean" ? value : null,
      allowOverlay: false,
      readonly: !options.editable,
      themeOverride,
    };
  }

  return {
    kind: GridCellKind.Text,
    data: value === null ? "" : String(value),
    displayData: displayValue(value, column),
    allowOverlay: true,
    readonly: !options.editable,
    contentAlign: column.type === "number" ? "right" : undefined,
    themeOverride,
  };
}

export function isValidCellText(text: string, column: DataGridColumn): boolean {
  if (column.type === "number") {
    return text.trim() === "" || numericPattern.test(text.trim());
  }

  if (column.type === "json") {
    try {
      JSON.parse(text);
      return true;
    } catch {
      return false;
    }
  }

  return true;
}

export function fromEditedCell(
  cell: EditableGridCell,
  column: DataGridColumn,
): CellValue | undefined {
  switch (cell.kind) {
    case GridCellKind.Boolean:
      return typeof cell.data === "boolean" ? cell.data : null;
    case GridCellKind.Text:
      if (column.type === "number") {
        const text = cell.data.trim();
        if (text === "") {
          return null;
        }
        return numericPattern.test(text) ? Number(text) : undefined;
      }
      return cell.data;
    case GridCellKind.Number:
      return cell.data ?? null;
    case GridCellKind.Image:
    case GridCellKind.Markdown:
    case GridCellKind.Uri:
    case GridCellKind.Custom:
      return undefined;
  }
}
