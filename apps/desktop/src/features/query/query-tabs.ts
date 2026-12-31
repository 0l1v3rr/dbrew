import type { QueryLanguage } from "@/bindings.gen.ts";
import type { SavedTab } from "@/features/settings/api.ts";
import type { SqlTable } from "@/components/sql-editor/sql-completions.ts";
import type { SchemaNode } from "@/features/connections/types.ts";

export type QueryTab = Extract<SavedTab, { kind: "query" }>;

const queryTitle = /^Query (\d+)$/;

export function defaultQuery(language: QueryLanguage, table: string | null, limit: number): string {
  if (language === "redis") {
    return `SCAN 0 MATCH * COUNT ${String(limit)}\n`;
  }
  return `SELECT * FROM ${table ?? "table_name"} LIMIT ${String(limit)};\n`;
}

export function newQueryTab(
  tabs: readonly SavedTab[],
  connectionId: string,
  nodeId: string | null,
  sql: string,
): QueryTab {
  const numbers = tabs.map((tab) => Number(queryTitle.exec(tab.title)?.[1] ?? 0));

  return {
    kind: "query",
    id: `${connectionId}:query:${crypto.randomUUID()}`,
    title: `Query ${String(Math.max(0, ...numbers) + 1)}`,
    connectionId,
    nodeId,
    sql,
  };
}

export function toSqlTables(nodes: readonly SchemaNode[]): SqlTable[] {
  return nodes.flatMap((node) => {
    const children = node.children ?? [];

    if (node.kind !== "table" && node.kind !== "view") {
      return toSqlTables(children);
    }
    return [
      {
        name: node.label,
        columns: children
          .filter((child) => child.kind === "column")
          .map((child) => ({ name: child.label, type: child.detail ?? "" })),
      },
    ];
  });
}
