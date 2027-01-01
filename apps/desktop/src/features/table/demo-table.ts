import type {
  DataKind,
  RowChange,
  TableColumn,
  TablePage_Serialize,
  TableQuery_Deserialize,
} from "@/bindings.gen.ts";
import type { ColumnType } from "@/components/data-grid/types.ts";
import {
  filterRows,
  generateOrders,
  orderColumns,
  sortRows,
  statuses,
} from "@/features/demo/demo-orders.ts";

type DemoRow = ReturnType<typeof generateOrders>[number];

const kinds: Record<ColumnType, DataKind> = {
  text: "text",
  number: "number",
  boolean: "bool",
  json: "json",
  datetime: "date",
  uuid: "other",
};

const dataTypes: Record<ColumnType, string> = {
  text: "text",
  number: "numeric(12,2)",
  boolean: "boolean",
  json: "jsonb",
  datetime: "timestamptz",
  uuid: "uuid",
};

export const demoColumns: TableColumn[] = orderColumns.map((column) => ({
  name: column.id,
  ident: column.id,
  dataType: dataTypes[column.type],
  kind: kinds[column.type],
  primaryKey: column.primaryKey === true,
  foreignKey: false,
  nullable: column.id === "notes",
  hasDefault: column.primaryKey === true || column.id === "created_at",
  generated: false,
  values: column.id === "status" ? statuses : column.id === "paid" ? ["true", "false"] : undefined,
}));

const customerId: TableColumn = {
  name: "customer_id",
  ident: "customer_id",
  dataType: "uuid",
  kind: "other",
  primaryKey: false,
  foreignKey: true,
  nullable: false,
  hasDefault: false,
  generated: false,
};

const ordersTable = /public\.orders$/;

function columnsOf(table: string): TableColumn[] {
  return ordersTable.test(table)
    ? [...demoColumns.slice(0, 1), customerId, ...demoColumns.slice(1)]
    : demoColumns;
}

const tables = new Map<string, DemoRow[]>();

function rowsOf(table: string): DemoRow[] {
  let rows = tables.get(table);
  if (!rows) {
    rows = generateOrders(1_234, table.length);
    if (ordersTable.test(table)) {
      const customers = rowsOf(table.replace(ordersTable, "public.customers"));
      rows = rows.map((row, index) => ({
        ...row,
        values: { ...row.values, customer_id: customers[index % 40]?.key ?? null },
      }));
    }
    tables.set(table, rows);
  }
  return rows;
}

const equals = /^(\w+) = '(.*)'$/;
const isNull = /^(\w+) IS NULL$/;

function filtered(rows: readonly DemoRow[], filter: string): readonly DemoRow[] {
  const conditions = filter
    .replaceAll(/[()]/g, "")
    .split(/\s+AND\s+/i)
    .map((part) => {
      const [, column, value] = equals.exec(part.trim()) ?? isNull.exec(part.trim()) ?? [];
      return column === undefined ? null : { column, value: value?.replaceAll("''", "'") ?? null };
    });

  if (filter.trim() === "" || conditions.includes(null)) {
    return filterRows(rows, filter);
  }
  return rows.filter((row) =>
    conditions.every(
      (condition) => condition && (row.values[condition.column] ?? null) === condition.value,
    ),
  );
}

export async function loadDemoTable(
  table: string,
  query: TableQuery_Deserialize,
): Promise<TablePage_Serialize> {
  await new Promise((resolve) => setTimeout(resolve, 250));

  if (query.filter.includes(";")) {
    throw new Error("A filter is one condition: remove the semicolon.");
  }

  const names = query.columns ?? columnsOf(table).map((column) => column.name);
  const matching = sortRows(
    filtered(rowsOf(table), query.filter),
    query.sort.map((entry) => ({
      columnId: entry.column,
      direction: entry.descending ? "desc" : "asc",
    })),
  );
  const rows = matching.slice(query.offset, query.offset + query.limit);

  return {
    columns: columnsOf(table).map((column) => ({ ...column, values: column.values ?? null })),
    rows: rows.map((row) => ({
      key: [row.key],
      values: names.map((name) => row.values[name] ?? null),
    })),
    hasMore: matching.length > query.offset + query.limit,
    estimatedRows: rowsOf(table).length,
    readOnly: table.endsWith("revenue_by_day")
      ? "view"
      : table.endsWith("audit.events")
        ? "noPermission"
        : null,
  };
}

export async function countDemoRows(table: string, filter: string): Promise<number> {
  await new Promise((resolve) => setTimeout(resolve, 600));
  return filtered(rowsOf(table), filter).length;
}

function demoLiteral(value: string | null | undefined): string {
  return typeof value === "string" ? `'${value.replaceAll("'", "''")}'` : "NULL";
}

export function demoChangesSql(table: string, changes: readonly RowChange[]): string {
  return changes
    .map((change) => {
      if (change.kind === "insert") {
        const columns = Object.keys(change.values).join(", ");
        if (columns === "") {
          return `INSERT INTO ${table} DEFAULT VALUES;`;
        }
        const values = Object.values(change.values).map(demoLiteral).join(", ");
        return `INSERT INTO ${table} (${columns}) VALUES (${values});`;
      }
      const row = `WHERE id = ${demoLiteral(change.key[0])}`;
      if (change.kind === "delete") {
        return `DELETE FROM ${table} ${row};`;
      }
      const values = Object.entries(change.values).map(
        ([column, value]) => `${column} = ${demoLiteral(value)}`,
      );
      return `UPDATE ${table} SET ${values.join(", ")} ${row};`;
    })
    .join("\n");
}

export function saveDemoTable(table: string, changes: readonly RowChange[]): void {
  let rows = rowsOf(table);

  for (const change of changes) {
    if (change.kind === "insert") {
      const id = change.values.id ?? crypto.randomUUID();
      rows = [...rows, { key: id, values: { ...change.values, id } }];
      continue;
    }

    const [id] = change.key;
    if (!rows.some((row) => row.key === id)) {
      throw new Error("a row was changed or deleted in the meantime, so nothing was saved");
    }
    rows =
      change.kind === "delete"
        ? rows.filter((row) => row.key !== id)
        : rows.map((row) =>
            row.key === id ? { key: row.key, values: { ...row.values, ...change.values } } : row,
          );
  }

  tables.set(table, rows);
}
