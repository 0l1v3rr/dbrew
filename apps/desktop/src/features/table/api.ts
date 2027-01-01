import { isTauri } from "@tauri-apps/api/core";
import {
  commands,
  type RowChange,
  type TablePage_Serialize,
  type TableQuery_Deserialize,
} from "@/bindings.gen.ts";
import {
  countDemoRows,
  demoChangesSql,
  loadDemoTable,
  saveDemoTable,
} from "@/features/table/demo-table.ts";

export type TablePage = TablePage_Serialize;
export type TableQuery = TableQuery_Deserialize;

export async function loadTable(
  connectionId: string,
  table: string,
  query: TableQuery,
): Promise<TablePage> {
  if (!isTauri()) {
    return loadDemoTable(`${connectionId}:${table}`, query);
  }

  return commands.loadTable(connectionId, table, query);
}

/** Counts every row the filter leaves. `stopQuery` stops it by `runId`. */
export async function countRows(
  connectionId: string,
  runId: string,
  table: string,
  filter: string,
): Promise<number> {
  if (!isTauri()) {
    return countDemoRows(`${connectionId}:${table}`, filter);
  }

  const rows = await commands.countRows(connectionId, runId, table, filter);
  if (rows === null) {
    throw new Error("The database returned no count.");
  }
  return rows;
}

/** The SQL `saveTable` runs for the changes, for the user to read. */
export async function tableChangesSql(
  connectionId: string,
  table: string,
  changes: RowChange[],
): Promise<string> {
  return isTauri()
    ? commands.tableChangesSql(connectionId, table, changes)
    : demoChangesSql(table, changes);
}

export async function saveTable(
  connectionId: string,
  table: string,
  changes: RowChange[],
): Promise<void> {
  if (!isTauri()) {
    saveDemoTable(`${connectionId}:${table}`, changes);
    return;
  }

  await commands.saveTable(connectionId, table, changes);
}
