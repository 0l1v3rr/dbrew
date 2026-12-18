import type { SchemaNode } from "@/features/connections/types.ts";
import { defaultQuery } from "@/features/query/query-tabs.ts";

export type SampleStatement = {
  label: string;
  sql: string;
};

export function findSchemaNode(nodes: readonly SchemaNode[], id: string): SchemaNode | null {
  for (const node of nodes) {
    const found = node.id === id ? node : findSchemaNode(node.children ?? [], id);

    if (found) {
      return found;
    }
  }
  return null;
}

export function sampleStatements(table: SchemaNode, limit: number): SampleStatement[] {
  const columns = (table.children ?? [])
    .filter((child) => child.kind === "column")
    .map((child) => ({
      name: child.id.slice(table.id.length + 1),
      value: `'[${child.label}]'`,
    }));

  if (columns.length === 0) {
    return [];
  }

  const names = columns.map((column) => column.name).join(", ");
  const values = columns.map((column) => column.value).join(", ");
  const assignments = columns.map((column) => `${column.name} = ${column.value}`).join(",\n    ");

  return [
    { label: "SELECT *", sql: defaultQuery(table.id, limit).trimEnd() },
    { label: "SELECT", sql: `SELECT ${names}\nFROM ${table.id}\nLIMIT ${String(limit)};` },
    { label: "INSERT", sql: `INSERT INTO ${table.id} (${names})\nVALUES (${values});` },
    { label: "UPDATE", sql: `UPDATE ${table.id}\nSET ${assignments}\nWHERE false;` },
    { label: "DELETE", sql: `DELETE FROM ${table.id}\nWHERE false;` },
  ];
}
