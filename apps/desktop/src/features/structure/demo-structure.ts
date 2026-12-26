import type {
  DatabaseOptions,
  Property,
  SchemaObjects_Serialize,
  SchemaStructure_Serialize,
  StructureChange,
  TableStructure_Serialize,
} from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import { demoAccessSql } from "@/features/users/demo-access-sql.ts";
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
    canCreate: true,
    support: {
      cascade: true,
      restartIdentity: true,
      comments: true,
      autoIncrement: true,
      alter: true,
      types: [
        "bigint",
        "integer",
        "text",
        "varchar(255)",
        "boolean",
        "timestamptz",
        "uuid",
        "jsonb",
      ],
    },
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
        canAlter: isTable,
      };
    }),
  };
}

const orderStatus = ["pending", "paid", "shipped", "cancelled"];

const priceFunction = `CREATE OR REPLACE FUNCTION public.log_price_change()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  -- Only a real change is worth a row.
  IF NEW.price IS DISTINCT FROM OLD.price THEN
    INSERT INTO audit.events (actor, payload)
    VALUES (current_user, jsonb_build_object('product', NEW.id, 'from', OLD.price, 'to', NEW.price));
  END IF;
  RETURN NEW;
END;
$function$`;

const totalFunction = `CREATE OR REPLACE FUNCTION public.order_total(order_id uuid)
 RETURNS numeric
 LANGUAGE sql
 STABLE
AS $function$
  SELECT coalesce(sum(quantity * unit_price), 0)
  FROM order_items
  WHERE order_items.order_id = $1
$function$`;

export function demoSchemaObjects(schemaId: string): SchemaObjects_Serialize {
  if (schemaId !== "public") {
    return { routines: [], triggers: [], enums: [] };
  }
  const facts = (volatility: string): Property[] => [
    { label: "Volatility", value: volatility },
    { label: "Security", value: "Invoker" },
    { label: "Owner", value: "shop" },
  ];
  return {
    routines: [
      {
        id: "public.log_price_change",
        name: "log_price_change",
        kind: "function",
        arguments: "",
        returns: "trigger",
        language: "plpgsql",
        comment: "Keeps every price a product ever had.",
        properties: facts("Volatile"),
        source: priceFunction,
      },
      {
        id: "public.order_total",
        name: "order_total",
        kind: "function",
        arguments: "order_id uuid",
        returns: "numeric",
        language: "sql",
        comment: null,
        properties: facts("Stable"),
        source: totalFunction,
      },
    ],
    triggers: [
      {
        id: "public.products/products_price_history",
        name: "products_price_history",
        table: "public.products",
        tableName: "products",
        timing: "AFTER",
        events: ["UPDATE"],
        enabled: true,
        source:
          "CREATE TRIGGER products_price_history AFTER UPDATE OF price ON products FOR EACH ROW EXECUTE FUNCTION log_price_change()",
        function: {
          id: "public.log_price_change",
          name: "log_price_change",
          source: priceFunction,
        },
      },
    ],
    enums: [
      {
        name: "order_status",
        comment: null,
        values: orderStatus,
        usedBy: [{ table: "public.orders", tableName: "orders", column: "status" }],
      },
    ],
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
      generated: false,
      values: column.detail === "order_status" ? orderStatus : null,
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
          canDrop: true,
        },
      ];
    }),
    checks:
      tableId === "public.orders"
        ? [{ name: "orders_total_check", condition: "total >= 0", canDrop: true }]
        : [],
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

type ColumnInput = Extract<StructureChange, { kind: "addColumn" }>["column"];

function definition(column: ColumnInput): string {
  return [
    `"${column.name}" ${column.dataType}`,
    column.nullable ? "" : " NOT NULL",
    column.default ? ` DEFAULT ${column.default}` : "",
    column.autoIncrement ? " GENERATED BY DEFAULT AS IDENTITY" : "",
  ].join("");
}

function list(names: readonly string[]): string {
  return names.map((name) => `"${name}"`).join(", ");
}

/** Roughly the SQL of the PostgreSQL driver, so the browser build has something to show. */
export const demoDatabaseOptions: DatabaseOptions = {
  encodings: [
    { name: "LATIN1", collations: ["C", "POSIX"] },
    { name: "UTF8", collations: ["C", "C.utf8", "en_US.utf8", "POSIX"] },
  ],
  defaultEncoding: "UTF8",
  defaultCollation: "en_US.utf8",
  showsEveryDatabase: false,
};

export function demoChangeSql(change: StructureChange): string {
  const cascade = "cascade" in change && change.cascade ? " CASCADE" : "";
  switch (change.kind) {
    case "access":
      return demoAccessSql(change.change);
    case "createDatabase":
      return `CREATE DATABASE "${change.name}"${change.encoding ? ` ENCODING '${change.encoding}'` : ""}${change.collation ? ` LOCALE '${change.collation}'` : ""};`;
    case "createTable": {
      const lines = change.columns.map((column) => `  ${definition(column)}`);
      if (change.primaryKey.length > 0) {
        lines.push(`  PRIMARY KEY (${list(change.primaryKey)})`);
      }
      return `CREATE TABLE ${change.schema}."${change.name}" (\n${lines.join(",\n")}\n);`;
    }
    case "editTable":
      return `ALTER TABLE ${change.table} RENAME TO "${change.name}";`;
    case "drop":
      return `DROP TABLE ${change.relations.join(", ")}${cascade};`;
    case "truncate":
      return `TRUNCATE TABLE ${change.tables.join(", ")}${change.restartIdentity ? " RESTART IDENTITY" : ""}${cascade};`;
    case "addColumn":
      return `ALTER TABLE ${change.table} ADD COLUMN ${definition(change.column)};`;
    case "editColumn":
      return `ALTER TABLE ${change.table} ALTER COLUMN "${change.column}" TYPE ${change.to.dataType};`;
    case "dropColumns":
      return `ALTER TABLE ${change.table} ${change.columns
        .map((column) => `DROP COLUMN "${column}"${cascade}`)
        .join(", ")};`;
    case "addIndex":
      return change.index.kind === "primary"
        ? `ALTER TABLE ${change.table} ADD PRIMARY KEY (${list(change.index.columns)});`
        : `CREATE ${change.index.kind === "unique" ? "UNIQUE " : ""}INDEX "${change.index.name}" ON ${change.table} (${list(change.index.columns)});`;
    case "dropIndex":
      return `DROP INDEX "${change.index}"${cascade};`;
    case "addForeignKey":
      return `ALTER TABLE ${change.table} ADD FOREIGN KEY (${list(change.key.columns)}) REFERENCES ${change.key.references} (${list(change.key.referencedColumns)});`;
    case "addCheck":
      return `ALTER TABLE ${change.table} ADD ${change.name ? `CONSTRAINT "${change.name}" ` : ""}CHECK (${change.condition});`;
    case "dropCheck":
    case "dropForeignKey":
      return `ALTER TABLE ${change.table} DROP CONSTRAINT "${change.name}";`;
  }
}
