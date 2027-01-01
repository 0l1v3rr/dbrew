import type { ForeignKeyStructure } from "@/bindings.gen.ts";
import type { CellValue } from "@/components/data-grid/types.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import { findSchemaNode } from "@/features/query/sample-statements.ts";
import { valueCondition } from "@/features/table/table-rows.ts";

export type ReferencedRow = { table: SchemaNode; filter: string } | { problem: string };

/** The table and the filter that find the row a foreign key points to. */
export function referencedRow(
  foreignKeys: readonly ForeignKeyStructure[],
  columnId: string,
  values: Readonly<Record<string, CellValue>>,
  schema: readonly SchemaNode[],
): ReferencedRow {
  const keys = foreignKeys.filter((key) => key.columns.includes(columnId));
  const key = keys.find((entry) => entry.columns.every((name) => values[name] !== undefined));
  if (!key) {
    const hidden = keys[0]?.columns.filter((name) => values[name] === undefined) ?? [];
    return {
      problem:
        hidden.length > 0
          ? `The key has more columns. Show ${hidden.join(", ")} first.`
          : `${columnId} is not a foreign key anymore.`,
    };
  }

  if (key.columns.some((name) => values[name] === null)) {
    return { problem: "A part of the key is NULL, so it points to no row." };
  }

  const table = findSchemaNode(schema, key.references);
  if (!table) {
    return { problem: `${key.references} is not in the schema of this connection.` };
  }

  const conditions = key.columns.map((name, index) => {
    const target = table.children?.find((child) => child.label === key.referencedColumns[index]);
    return target
      ? valueCondition({ ident: target.id.slice(table.id.length + 1) }, values[name] ?? null)
      : null;
  });
  return conditions.includes(null)
    ? { problem: `Refresh the connection: ${table.label} has changed.` }
    : { table, filter: conditions.join(" AND ") };
}
