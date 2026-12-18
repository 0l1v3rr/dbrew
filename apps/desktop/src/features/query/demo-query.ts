import type { QueryResult } from "@/bindings.gen.ts";
import { generateOrders } from "@/features/demo/demo-orders.ts";
import { demoColumns } from "@/features/table/demo-table.ts";

const stops = new Map<string, () => void>();

function demoResult(sql: string): QueryResult {
  if (!/^\s*(select|with|show|explain|table|values)\b/i.test(sql)) {
    return { columns: [], rows: [], truncated: false, rowsAffected: 3 };
  }

  return {
    columns: demoColumns.map(({ name, dataType, kind }) => ({ name, dataType, kind })),
    rows: generateOrders(200, sql.length).map((row) =>
      demoColumns.map((column) => row.values[column.name] ?? null),
    ),
    truncated: false,
    rowsAffected: 0,
  };
}

export function runDemoQuery(runId: string, sql: string): Promise<QueryResult> {
  const seconds = Number(/pg_sleep\((\d+)\)/i.exec(sql)?.[1] ?? 0);

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stops.delete(runId);
      resolve(demoResult(sql));
    }, seconds * 1000);

    stops.set(runId, () => {
      clearTimeout(timer);
      reject(new Error("canceling statement due to user request"));
    });
  });
}

export function stopDemoQuery(runId: string): void {
  stops.get(runId)?.();
  stops.delete(runId);
}
