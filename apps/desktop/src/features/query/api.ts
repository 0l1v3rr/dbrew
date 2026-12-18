import { isTauri } from "@tauri-apps/api/core";
import { commands, type QueryResult } from "@/bindings.gen.ts";
import { runDemoQuery, stopDemoQuery } from "@/features/query/demo-query.ts";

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
