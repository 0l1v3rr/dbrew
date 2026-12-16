export type ColumnType = "text" | "number" | "boolean" | "json" | "datetime" | "uuid";

export type CellValue = string | number | boolean | null;

export type DataGridColumn = {
  id: string;
  title: string;
  type: ColumnType;
  width?: number;
  primaryKey?: boolean;
};

export type DataRow = {
  key: string;
  values: Readonly<Record<string, CellValue>>;
};

export type CellEdit = {
  rowKey: string;
  columnId: string;
  value: CellValue;
  original: CellValue;
};

export type SortState = {
  columnId: string;
  direction: "asc" | "desc";
} | null;

export type DataGridSelection = {
  cell: { row: DataRow; column: DataGridColumn; value: CellValue } | null;
  cellCount: number;
  rowKeys: readonly string[];
};
