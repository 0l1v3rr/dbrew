import type { ForeignKey, TableDetails_Serialize } from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import type { SavedTab } from "@/features/settings/api.ts";

export type DiagramColumn = {
  name: string;
  type: string;
  primary: boolean;
  foreign: boolean;
  unique: boolean;
  indexed: boolean;
  nullable: boolean;
};

export type DiagramTable = {
  id: string;
  name: string;
  schema: string | null;
  rows: number | null;
  columns: DiagramColumn[];
};

export type TableDetails = TableDetails_Serialize;

export type ColumnBadge = "PK" | "FK" | "UK" | "IX";

export type DiagramTab = Extract<SavedTab, { kind: "diagram" }>;

export type DiagramLayout = Pick<DiagramTab, "hiddenTables" | "keysOnly" | "positions">;

type Known = {
  foreign: ReadonlySet<string>;
  details: ReadonlyMap<string, TableDetails>;
};

function collect(
  nodes: readonly SchemaNode[],
  schema: string | null,
  known: Known,
): DiagramTable[] {
  return nodes.flatMap((node) => {
    const children = node.children ?? [];
    if (node.kind !== "table") {
      return collect(children, schema ?? node.label, known);
    }
    const details = known.details.get(node.id);
    return [
      {
        id: node.id,
        name: node.label,
        schema,
        rows: details?.rows ?? null,
        columns: children
          .filter((child) => child.kind === "column")
          .map((child) => {
            const column = details?.columns.find((entry) => entry.name === child.label);
            return {
              name: child.label,
              type: child.detail ?? "",
              primary: child.key === "primary",
              foreign: child.key === "foreign" || known.foreign.has(columnId(node.id, child.label)),
              unique: column?.unique ?? false,
              indexed: column?.indexed ?? false,
              nullable: column?.nullable ?? false,
            };
          }),
      },
    ];
  });
}

export function columnId(tableId: string, column: string): string {
  return `${tableId}\n${column}`;
}

export function toDiagramTables(
  schema: readonly SchemaNode[],
  keys: readonly ForeignKey[],
  details: readonly TableDetails[],
): DiagramTable[] {
  const foreign = new Set(
    keys.flatMap((key) => key.columns.map((column) => columnId(key.table, column))),
  );
  const tables = collect(schema, null, {
    foreign,
    details: new Map(details.map((entry) => [entry.table, entry])),
  });
  const schemas = new Set(tables.map((table) => table.schema));
  return schemas.size > 1 ? tables : tables.map((table) => ({ ...table, schema: null }));
}

export function visibleTables(
  tables: readonly DiagramTable[],
  hiddenTables: readonly string[],
  keysOnly: boolean,
): DiagramTable[] {
  const hidden = new Set(hiddenTables);
  return tables
    .filter((table) => !hidden.has(table.id))
    .map((table) =>
      keysOnly
        ? {
            ...table,
            columns: table.columns.filter(
              (column) => column.primary || column.foreign || column.unique,
            ),
          }
        : table,
    );
}

export function searchTables(tables: readonly DiagramTable[], search: string): DiagramTable[] {
  const needle = search.trim().toLowerCase();
  if (needle === "") {
    return [...tables];
  }
  return tables.flatMap((table) => {
    if (table.name.toLowerCase().includes(needle)) {
      return [table];
    }
    const columns = table.columns.filter((column) => column.name.toLowerCase().includes(needle));
    return columns.length > 0 ? [{ ...table, columns }] : [];
  });
}

/** The key badges of a column. A primary key is unique and indexed, a unique column indexed. */
export function columnBadges(column: DiagramColumn): ColumnBadge[] {
  const badges: ColumnBadge[] = [];
  if (column.primary) {
    badges.push("PK");
  }
  if (column.foreign) {
    badges.push("FK");
  }
  if (column.unique && !column.primary) {
    badges.push("UK");
  }
  if (column.indexed && !column.primary && !column.unique) {
    badges.push("IX");
  }
  return badges;
}

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumSignificantDigits: 2,
});

/** The row estimate as the header shows it, "~1.2K rows". Null when the database has none. */
export function rowCount(rows: number | null): string | null {
  if (rows === null) {
    return null;
  }
  return `~${compact.format(rows)} ${rows === 1 ? "row" : "rows"}`;
}

export function relationType(key: ForeignKey): string {
  const type = key.unique ? "One to One" : "Many to One";
  return `${type}, ${key.nullable ? "optional" : "required"}`;
}
