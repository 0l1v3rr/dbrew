import { z } from "zod";
import type { RowChange, TableColumn, TableRow } from "@/bindings.gen.ts";
import {
  arrangeRows,
  listPendingChanges,
  resolveCellValue,
  type PendingChanges,
} from "@/components/data-grid/pending-changes.ts";
import type { CellValue, DataRow, InsertedRow } from "@/components/data-grid/types.ts";

const keySchema = z.array(z.string());

function rowKey(row: TableRow, index: number): string {
  return row.key.length > 0 ? JSON.stringify(row.key) : `row-${String(index)}`;
}

function primaryKey(key: string): string[] {
  return keySchema.parse(JSON.parse(key));
}

export function toDataRows(rows: readonly TableRow[], columns: readonly string[]): DataRow[] {
  return rows.map((row, index) => ({
    key: rowKey(row, index),
    values: Object.fromEntries(columns.map((name, column) => [name, row.values[column] ?? null])),
  }));
}

export function toRowChanges(
  changes: PendingChanges,
  columns: readonly TableColumn[],
): RowChange[] {
  const writable = new Set(
    columns.filter((column) => !column.generated).map((column) => column.name),
  );

  return listPendingChanges(changes).map((change): RowChange => {
    switch (change.kind) {
      case "update":
        return { kind: "update", key: primaryKey(change.rowKey), values: { ...change.values } };
      case "delete":
        return { kind: "delete", key: primaryKey(change.rowKey) };
      case "insert":
        return {
          kind: "insert",
          values: Object.fromEntries(
            Object.entries(change.row.values).filter(
              ([name, value]) => value !== null && writable.has(name),
            ),
          ),
        };
    }
  });
}

export function toDeletes(rowKeys: readonly string[]): RowChange[] {
  return rowKeys.map((key) => ({ kind: "delete", key: primaryKey(key) }));
}

export function describeKey(rowKey: string, columns: readonly TableColumn[]): string {
  const names = columns.filter((column) => column.primaryKey).map((column) => column.name);
  return primaryKey(rowKey)
    .map((value, index) => `${names[index] ?? "?"} = ${value}`)
    .join(", ");
}

function newKey(): string {
  return `new-${crypto.randomUUID()}`;
}

export function isNewRow(key: string): boolean {
  return key.startsWith("new-");
}

export function emptyRow(columns: readonly string[]): InsertedRow {
  return { key: newKey(), values: Object.fromEntries(columns.map((name) => [name, null])) };
}

export function copyRows(
  rows: readonly DataRow[],
  changes: PendingChanges,
  rowKeys: readonly string[],
  columns: readonly TableColumn[],
): InsertedRow[] {
  const selected = new Set(rowKeys);
  const sources = arrangeRows(rows, changes.inserted).filter((row) => selected.has(row.key));
  let after = sources.at(-1)?.key;

  return sources.map((source) => {
    const copy: InsertedRow = {
      key: newKey(),
      after,
      values: Object.fromEntries(
        Object.keys(source.values).map((name): [string, CellValue] => {
          const column = columns.find((entry) => entry.name === name);
          const fresh = !column || column.generated || (column.primaryKey && column.hasDefault);
          return [name, fresh ? null : resolveCellValue(changes, source, name)];
        }),
      ),
    };
    after = copy.key;
    return copy;
  });
}

export function valueCondition(column: TableColumn, value: CellValue): string {
  return value === null
    ? `${column.ident} IS NULL`
    : `${column.ident} = '${value.replaceAll("'", "''")}'`;
}

export function addCondition(filter: string, condition: string): string {
  const current = filter.trim();
  return current === "" ? condition : `(${current}) AND ${condition}`;
}

export type RowCount = {
  offset: number;
  count: number;
  hasMore: boolean;
  estimatedRows: number | null;
  /** What an exact count found, for the same filter. */
  counted: number | null;
  filtered: boolean;
};

export function describeRows({
  offset,
  count,
  hasMore,
  estimatedRows,
  counted,
  filtered,
}: RowCount): string {
  const last = offset + count;

  if (count === 0) {
    return offset === 0 ? "No rows" : "No more rows";
  }

  const range = `${(offset + 1).toLocaleString()}-${last.toLocaleString()}`;

  if (!hasMore) {
    return offset === 0
      ? `${last.toLocaleString()} ${last === 1 ? "row" : "rows"}`
      : `${range} of ${last.toLocaleString()}`;
  }
  if (counted !== null) {
    return `${range} of ${counted.toLocaleString()}`;
  }
  if (!filtered && estimatedRows !== null && estimatedRows > last) {
    return `${range} of ~${Math.round(estimatedRows).toLocaleString()}`;
  }
  return `${range} of ${last.toLocaleString()}+`;
}
