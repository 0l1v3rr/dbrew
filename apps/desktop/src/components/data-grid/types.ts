import type { SelectionStats } from "@/components/data-grid/selection-stats.ts";

export type ColumnType = "text" | "number" | "boolean" | "json" | "datetime" | "uuid";

/** What a calendar picks: a day, or the day of a date with a time. */
export type CalendarMode = "day" | "dayTime";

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
  nullable?: boolean;
  /** The values to pick from, when the column takes no others. */
  values?: readonly string[];
  /** Set when the values are dates. */
  calendar?: CalendarMode;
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
