import { isTauri } from "@tauri-apps/api/core";
import { commands, type QueryResult } from "@/bindings.gen.ts";
import { demoUnfilteredWrites, runDemoQuery, stopDemoQuery } from "@/features/query/demo-query.ts";

/** The statements that change every row of a table because a WHERE is missing. */
export async function unfilteredWrites(connectionId: string, sql: string): Promise<string[]> {
  return isTauri() ? commands.unfilteredWrites(connectionId, sql) : demoUnfilteredWrites(sql);
}

export async function runQuery(
  connectionId: string,
  runId: string,
  sql: string,
): Promise<QueryResult> {
  return isTauri() ? commands.runQuery(connectionId, runId, sql) : runDemoQuery(runId, sql);
}

export async function stopQuery(connectionId: string, runId: string): Promise<void> {
  if (isTauri()) {
    await commands.stopQuery(connectionId, runId);
  } else {
    stopDemoQuery(runId);
  }
}
