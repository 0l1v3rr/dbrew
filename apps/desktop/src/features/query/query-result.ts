import type { QueryResult } from "@/bindings.gen.ts";
import type { DataGridColumn, DataRow } from "@/components/data-grid/types.ts";
import { gridColumnType } from "@/features/table/table-columns.ts";

export type ResultGrid = {
  columns: DataGridColumn[];
  rows: DataRow[];
};

// Columns are named by their position: a result may have two columns with the same name.
export function toResultGrid(result: Pick<QueryResult, "columns" | "rows">): ResultGrid {
  return {
    columns: result.columns.map((column, index) => ({
      id: String(index),
      title: column.name,
      type: gridColumnType(column.kind, column.dataType),
    })),
    rows: result.rows.map((values, row) => ({
      key: String(row),
      values: Object.fromEntries(values.map((value, index) => [String(index), value])),
    })),
  };
}

function count(value: number, noun: string): string {
  return `${value.toLocaleString()} ${value === 1 ? noun : `${noun}s`}`;
}

export function describeResult(result: QueryResult): string {
  if (result.columns.length === 0) {
    return `${count(result.rowsAffected, "row")} affected`;
  }
  return result.truncated
    ? `First ${result.rows.length.toLocaleString()} rows`
    : count(result.rows.length, "row");
}
