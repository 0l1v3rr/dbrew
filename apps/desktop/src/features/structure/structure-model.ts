import type { StructureChange } from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import type { SavedTab } from "@/features/settings/api.ts";
import type { RelationSummary } from "@/features/structure/api.ts";

export type StructureTab = Extract<SavedTab, { kind: "structure" }>;

/** Where a structure tab is: a schema, and the table it is opened on, if any. */
export type StructureLocation = Pick<StructureTab, "schemaId" | "tableId">;

export type SortKey = "name" | "rows" | "dataBytes" | "indexBytes" | "totalBytes";

export type RelationSort = { key: SortKey; descending: boolean };

/** What the user asked to change, before the dialog confirmed it. */
export type ChangeRequest =
  | { kind: "drop"; relations: RelationSummary[] }
  | { kind: "truncate"; relations: RelationSummary[] }
  | { kind: "dropColumns"; table: RelationSummary; columns: string[] };

export type ChangeText = {
  title: string;
  description: string;
  actionLabel: string;
  /** What the user types to confirm; null when the change names several things. */
  confirmText: string | null;
  /** What CASCADE adds to the change, for the engines that have it. */
  cascadeLabel: string;
  done: string;
};

function contains(node: SchemaNode, id: string): boolean {
  return node.id === id || (node.children ?? []).some((child) => contains(child, id));
}

/** The schema a node belongs to: the top node of the tree that is it or holds it. */
export function schemaOf(schema: readonly SchemaNode[], nodeId: string): SchemaNode | undefined {
  return schema.find((node) => contains(node, nodeId));
}

/** Where the Structure item of a node of the sidebar leads: its schema, and the node when it is a table or view. */
export function locationOf(schema: readonly SchemaNode[], node: SchemaNode): StructureLocation {
  return {
    schemaId: schemaOf(schema, node.id)?.id ?? null,
    tableId: node.kind === "table" || node.kind === "view" ? node.id : null,
  };
}

/** Data and indexes together; null when the engine keeps neither size. */
export function totalBytes(relation: RelationSummary): number | null {
  return relation.dataBytes === null && relation.indexBytes === null
    ? null
    : (relation.dataBytes ?? 0) + (relation.indexBytes ?? 0);
}

function sortValue(relation: RelationSummary, key: SortKey): string | number | null {
  return key === "totalBytes" ? totalBytes(relation) : relation[key];
}

/** The relations whose name or comment has the search text, sorted. Unknown values go last. */
export function listRelations(
  relations: readonly RelationSummary[],
  search: string,
  sort: RelationSort,
): RelationSummary[] {
  const needle = search.trim().toLowerCase();
  const direction = sort.descending ? -1 : 1;
  return relations
    .filter(
      (relation) =>
        needle === "" ||
        relation.name.toLowerCase().includes(needle) ||
        (relation.comment ?? "").toLowerCase().includes(needle),
    )
    .sort((first, second) => {
      const a = sortValue(first, sort.key);
      const b = sortValue(second, sort.key);
      if (a === null || b === null) {
        return a === b ? first.name.localeCompare(second.name) : a === null ? 1 : -1;
      }
      const order = typeof a === "string" ? a.localeCompare(String(b)) : a - Number(b);
      return order === 0 ? first.name.localeCompare(second.name) : order * direction;
    });
}

/** A click on a column header: its first sort (names up, numbers down), then the other way. */
export function nextSort(current: RelationSort, key: SortKey): RelationSort {
  return current.key === key
    ? { key, descending: !current.descending }
    : { key, descending: key !== "name" };
}

/** The labels of the properties the relations have, in the order they first appear. */
export function propertyLabels(relations: readonly RelationSummary[]): string[] {
  return [
    ...new Set(relations.flatMap((relation) => relation.properties.map((entry) => entry.label))),
  ];
}

const units = ["B", "KB", "MB", "GB", "TB"];

/** A size in the largest unit that keeps it at 1 or more: "42.5 KB", "267 KB". */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unit] ?? "B"}`;
}

/** A row estimate as the table view shows it: "~48,210". */
export function formatRows(rows: number): string {
  return `~${Math.round(rows).toLocaleString("en-US")}`;
}

export function toStructureChange(request: ChangeRequest, cascade: boolean): StructureChange {
  switch (request.kind) {
    case "drop":
      return { kind: "drop", relations: request.relations.map((entry) => entry.id), cascade };
    case "truncate":
      return { kind: "truncate", tables: request.relations.map((entry) => entry.id), cascade };
    case "dropColumns":
      return {
        kind: "dropColumns",
        table: request.table.id,
        columns: request.columns,
        cascade,
      };
  }
}

function kinds(relations: readonly RelationSummary[], one: boolean): string {
  const tables = relations.some((entry) => entry.kind === "table");
  const views = relations.some((entry) => entry.kind === "view");
  if (tables && views) {
    return "Tables and Views";
  }
  return views ? (one ? "View" : "Views") : one ? "Table" : "Tables";
}

function rowsOf(relation: RelationSummary): string {
  return relation.rows === null ? "all its rows" : `its ${formatRows(relation.rows)} rows`;
}

/** The words of the dialog and the toast of a change. */
export function describeChange(request: ChangeRequest): ChangeText {
  if (request.kind === "dropColumns") {
    const { table, columns } = request;
    const [only] = columns;
    if (columns.length === 1 && only !== undefined) {
      return {
        title: `Drop ${only}`,
        description: `This deletes the column ${only} of ${table.name} and every value in it.`,
        actionLabel: "Drop Column",
        confirmText: only,
        cascadeLabel: "Also drop what depends on the column (CASCADE)",
        done: `Dropped ${only}`,
      };
    }
    const count = `${String(columns.length)} Columns`;
    return {
      title: `Drop ${count}`,
      description: `This deletes ${String(columns.length)} columns of ${table.name} and every value in them: ${columns.join(", ")}.`,
      actionLabel: "Drop Columns",
      confirmText: null,
      cascadeLabel: "Also drop what depends on the columns (CASCADE)",
      done: `Dropped ${count}`,
    };
  }

  const { relations } = request;
  const [only] = relations;
  const names = relations.map((entry) => entry.name).join(", ");
  const count = `${String(relations.length)} ${kinds(relations, false)}`;
  if (request.kind === "truncate") {
    return relations.length === 1 && only !== undefined
      ? {
          title: `Truncate ${only.name}`,
          description: `This deletes ${only.rows === null ? "every row" : `all ${formatRows(only.rows)} rows`} of ${only.name}. The table itself stays.`,
          actionLabel: "Truncate Table",
          confirmText: only.name,
          cascadeLabel: "Also truncate the tables that point to it (CASCADE)",
          done: `Truncated ${only.name}`,
        }
      : {
          title: `Truncate ${count}`,
          description: `This deletes every row of ${count.toLowerCase()}: ${names}. The tables themselves stay.`,
          actionLabel: "Truncate Tables",
          confirmText: null,
          cascadeLabel: "Also truncate the tables that point to them (CASCADE)",
          done: `Truncated ${count}`,
        };
  }
  return relations.length === 1 && only !== undefined
    ? {
        title: `Drop ${only.name}`,
        description:
          only.kind === "view"
            ? `This deletes the view ${only.name}.`
            : `This deletes the table ${only.name} and ${rowsOf(only)}.`,
        actionLabel: `Drop ${kinds(relations, true)}`,
        confirmText: only.name,
        cascadeLabel: "Also drop what depends on it (CASCADE)",
        done: `Dropped ${only.name}`,
      }
    : {
        title: `Drop ${count}`,
        description: `This deletes ${count.toLowerCase()} and everything in them: ${names}.`,
        actionLabel: `Drop ${kinds(relations, false)}`,
        confirmText: null,
        cascadeLabel: "Also drop what depends on them (CASCADE)",
        done: `Dropped ${count}`,
      };
}
