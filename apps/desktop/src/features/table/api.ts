import { isTauri } from "@tauri-apps/api/core";
import {
  commands,
  type RowChange,
  type TablePage_Serialize,
  type TableQuery_Deserialize,
} from "@/bindings.gen.ts";
import { loadDemoTable, saveDemoTable } from "@/features/table/demo-table.ts";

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
