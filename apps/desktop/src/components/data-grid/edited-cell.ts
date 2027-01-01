import { createContext } from "react";
import type { CellValue, DataGridColumn } from "@/components/data-grid/types.ts";

export type EditedCell = {
  column: DataGridColumn;
  value: CellValue;
};

/** The selected cell, for the editor the grid opens over it: the grid itself passes only text. */
export const EditedCellContext = createContext<EditedCell | null>(null);

export function hasCellEditor(column: DataGridColumn): boolean {
  return column.values !== undefined || column.calendar !== undefined;
}
