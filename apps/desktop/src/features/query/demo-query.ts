import type { QueryResult } from "@/bindings.gen.ts";
import { generateOrders } from "@/features/demo/demo-orders.ts";
import { demoColumns } from "@/features/table/demo-table.ts";

const stops = new Map<string, () => void>();

function reply(columns: string[], rows: (string | null)[][]): QueryResult {
  return {
    columns: columns.map((name) => ({ name, dataType: "", kind: "text" })),
    rows,
    truncated: false,
    rowsAffected: 0,
  };
}

const demoReplies: Record<string, QueryResult> = {
  SCAN: reply(["Value"], [["0"], ['["shop:tags","shop:events","shop:customer:1"]']]),
  HGETALL: reply(
    ["Field", "Value"],
    [
      ["email", "customer1@example.com"],
      ["country", "HU"],
    ],
  ),
  INFO: reply(["Reply"], [["# Server\nredis_version:8.12.2\nredis_mode:standalone"]]),
};

function demoResult(sql: string): QueryResult {
  const known = demoReplies[sql.trim().split(/\s/)[0]?.toUpperCase() ?? ""];
  if (known) {
    return known;
  }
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

export function demoUnfilteredWrites(sql: string): string[] {
  return sql
    .split(";")
    .map((statement) => statement.trim())
    .filter((statement) => /^(update|delete)\b/i.test(statement) && !/\bwhere\b/i.test(statement));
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
