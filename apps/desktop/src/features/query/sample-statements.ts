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
    .map((child) => {
      const name = child.id.slice(table.id.length + 1);
      const value = `'[${child.label}]'`;
      return { name, value, assignment: `${name} = ${value}`, primary: child.key === "primary" };
    });

  if (columns.length === 0) {
    return [];
  }

  const names = columns.map((column) => column.name).join(", ");
  const values = columns.map((column) => column.value).join(", ");
  const assignments = columns.map((column) => column.assignment).join(",\n    ");
  const keys = columns.filter((column) => column.primary).map((column) => column.assignment);
  const where = keys.length === 0 ? "false" : keys.join(" AND ");

  return [
    { label: "SELECT *", sql: defaultQuery("sql", table.id, limit).trimEnd() },
    { label: "SELECT", sql: `SELECT ${names}\nFROM ${table.id}\nLIMIT ${String(limit)};` },
    { label: "INSERT", sql: `INSERT INTO ${table.id} (${names})\nVALUES (${values});` },
    { label: "UPDATE", sql: `UPDATE ${table.id}\nSET ${assignments}\nWHERE ${where};` },
    { label: "DELETE", sql: `DELETE FROM ${table.id}\nWHERE ${where};` },
  ];
}
