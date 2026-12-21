import type { SelectionStats } from "@/components/data-grid/selection-stats.ts";

export type ColumnType = "text" | "number" | "boolean" | "json" | "datetime" | "uuid";

export type CellValue = string | null;

export type DataGridColumn = {
  id: string;
  title: string;
  type: ColumnType;
  width?: number;
  primaryKey?: boolean;
  foreignKey?: boolean;
  readOnly?: boolean;
  hasDefault?: boolean;
};

export type DataRow = {
  key: string;
  values: Readonly<Record<string, CellValue>>;
};

export type InsertedRow = DataRow & {
  after?: string;
};

export type CellEdit = {
  rowKey: string;
  columnId: string;
  value: CellValue;
  original: CellValue;
};

export type SortEntry = {
  columnId: string;
  direction: "asc" | "desc";
};

export type SortState = readonly SortEntry[];

export type DataGridCell = {
  row: DataRow;
  column: DataGridColumn;
  value: CellValue;
};

export type DataGridSelection = {
  cell: DataGridCell | null;
  cellCount: number;
  rowKeys: readonly string[];
  stats: SelectionStats | null;
};
