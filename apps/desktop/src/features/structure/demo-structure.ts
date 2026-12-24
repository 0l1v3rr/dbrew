import type {
  SchemaStructure_Serialize,
  StructureChange,
  TableStructure_Serialize,
} from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import { demoForeignKeys, demoSchema, demoTableDetails } from "@/features/demo/demo-schema.ts";

const comments: Record<string, string> = {
  "public.customers": "Everyone who signed up, with or without orders.",
  "public.orders": "One row per checkout.",
  "audit.events": "Append only.",
};

function relations(nodes: readonly SchemaNode[]): SchemaNode[] {
  return nodes.flatMap((node) =>
    node.kind === "table" || node.kind === "view" ? [node] : relations(node.children ?? []),
  );
}

function find(id: string): SchemaNode | undefined {
  return relations(demoSchema).find((node) => node.id === id);
}

/** The structure of a schema of the demo connections, which the browser build shows. */
export function demoSchemaStructure(schemaId: string): SchemaStructure_Serialize {
  const schema = demoSchema.find((node) => node.id === schemaId);
  if (!schema) {
    throw new Error(`schema ${schemaId} does not exist`);
  }
  return {
    properties: [{ label: "Owner", value: "shop" }],
    cascade: true,
    relations: relations(schema.children ?? []).map((node) => {
      const isTable = node.kind === "table";
      const rows = demoTableDetails.find((entry) => entry.table === node.id)?.rows ?? null;
      return {
        id: node.id,
        name: node.label,
        kind: isTable ? "table" : "view",
        detail: null,
        rows: isTable ? rows : null,
        dataBytes: isTable && rows !== null ? 8192 + rows * 96 : null,
        indexBytes: isTable && rows !== null ? 16_384 + rows * 24 : null,
        comment: comments[node.id] ?? null,
        properties: [{ label: "Owner", value: "shop" }],
        canDrop: true,
        canTruncate: isTable,
        canDropColumns: isTable,
      };
    }),
  };
}

export function demoTableStructure(tableId: string): TableStructure_Serialize {
  const node = find(tableId);
  if (!node) {
    throw new Error(`table ${tableId} does not exist`);
  }
  const details = demoTableDetails.find((entry) => entry.table === tableId)?.columns ?? [];
  const columns = (node.children ?? []).map((column) => ({
    column,
    details: details.find((entry) => entry.name === column.label),
  }));
  return {
    columns: columns.map(({ column, details: found }) => ({
      name: column.label,
      dataType: column.detail ?? "",
      nullable: found?.nullable ?? false,
      default: column.label === "created_at" ? "now()" : null,
      extra: null,
      comment: null,
      key: column.key ?? null,
    })),
    indexes: columns.flatMap(({ column, details: found }) => {
      const primary = column.key === "primary";
      if (!primary && !found?.indexed) {
        return [];
      }
      const suffix = primary ? "pkey" : found?.unique ? "key" : "idx";
      return [
        {
          name: primary ? `${node.label}_${suffix}` : `${node.label}_${column.label}_${suffix}`,
          columns: [column.label],
          unique: primary || (found?.unique ?? false),
          primary,
          method: "btree",
        },
      ];
    }),
    foreignKeys: demoForeignKeys
      .filter((key) => key.table === tableId)
      .map((key) => ({
        name: `${node.label}_${key.columns.join("_")}_fkey`,
        columns: key.columns,
        references: key.references,
        referencedColumns: key.referencedColumns,
        onUpdate: "NO ACTION",
        onDelete: "NO ACTION",
      })),
  };
}

export function demoChangeSql(change: StructureChange): string {
  const cascade = change.cascade ? " CASCADE" : "";
  switch (change.kind) {
    case "drop":
      return `DROP TABLE ${change.relations.join(", ")}${cascade};`;
    case "truncate":
      return `TRUNCATE TABLE ${change.tables.join(", ")}${cascade};`;
    case "dropColumns":
      return `ALTER TABLE ${change.table} ${change.columns
        .map((column) => `DROP COLUMN "${column}"${cascade}`)
        .join(", ")};`;
  }
}
