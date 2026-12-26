import type { StructureChange } from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import type { SavedTab } from "@/features/settings/api.ts";
import type { RelationSummary, TableStructure } from "@/features/structure/api.ts";
import type { DatabaseUser } from "@/features/users/api.ts";

export type StructureTab = Extract<SavedTab, { kind: "structure" }>;

/** Where a structure tab is: a schema and what it lists of it, or a table. */
export type StructureLocation = Pick<StructureTab, "schemaId" | "tableId" | "section" | "itemId">;

/** Where to go; a section that is left out stays, so leaving a table leads back to it. */
export type StructureTarget = Pick<StructureTab, "schemaId" | "tableId"> &
  Partial<Pick<StructureTab, "section" | "itemId">>;

export type SortKey = "name" | "rows" | "dataBytes" | "indexBytes" | "totalBytes";

export type RelationSort = { key: SortKey; descending: boolean };

/** What the user asked to change, before the dialog confirmed it. */
export type ChangeRequest =
  | { kind: "drop"; relations: RelationSummary[] }
  | { kind: "truncate"; relations: RelationSummary[] }
  | { kind: "dropColumns"; table: RelationSummary; columns: string[] }
  | { kind: "dropIndex"; table: RelationSummary; index: TableStructure["indexes"][number] }
  | { kind: "dropForeignKey"; table: RelationSummary; name: string }
  | { kind: "dropCheck"; table: RelationSummary; name: string }
  | { kind: "dropUser"; user: DatabaseUser };

/** What the user can add to a change in the dialog, where the engine has it. */
export type ChangeOptions = { cascade: boolean; restartIdentity: boolean };

export type ChangeText = {
  title: string;
  description: string;
  actionLabel: string;
  /** What the user types to confirm; null when the change names several things. */
  confirmText: string | null;
  /** What CASCADE adds to the change, for the engines that have it; null when it adds nothing. */
  cascadeLabel: string | null;
  done: string;
};

function contains(node: SchemaNode, id: string): boolean {
  return node.id === id || (node.children ?? []).some((child) => contains(child, id));
}

export function findNode(nodes: readonly SchemaNode[], id: string): SchemaNode | undefined {
  for (const node of nodes) {
    const found = node.id === id ? node : findNode(node.children ?? [], id);
    if (found) {
      return found;
    }
  }
  return undefined;
}

/** The schema a node belongs to: the top node of the tree that is it or holds it. */
export function schemaOf(schema: readonly SchemaNode[], nodeId: string): SchemaNode | undefined {
  return schema.find((node) => contains(node, nodeId));
}

/** Where a node of the sidebar leads: a table or view, a function in its section, or a schema. */
export function locationOf(schema: readonly SchemaNode[], node: SchemaNode): StructureTarget {
  const isFunction = node.kind === "function";
  return {
    schemaId: schemaOf(schema, node.id)?.id ?? null,
    tableId: node.kind === "table" || node.kind === "view" ? node.id : null,
    section: isFunction ? "functions" : "relations",
    itemId: isFunction ? node.id : null,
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

/** The type of a column without the values it lists, which MySQL writes into it. */
export function shortType(dataType: string, values: readonly string[] | null): string {
  const list = values === null ? -1 : dataType.indexOf("(");
  return list === -1 ? dataType : dataType.slice(0, list);
}

/** A row estimate as the table view shows it: "~48,210". */
export function formatRows(rows: number): string {
  return `~${Math.round(rows).toLocaleString("en-US")}`;
}

export function toStructureChange(
  request: ChangeRequest,
  { cascade, restartIdentity }: ChangeOptions,
): StructureChange {
  switch (request.kind) {
    case "drop":
      return { kind: "drop", relations: request.relations.map((entry) => entry.id), cascade };
    case "truncate":
      return {
        kind: "truncate",
        tables: request.relations.map((entry) => entry.id),
        cascade,
        restartIdentity,
      };
    case "dropColumns":
      return {
        kind: "dropColumns",
        table: request.table.id,
        columns: request.columns,
        cascade,
      };
    case "dropIndex":
      return {
        kind: "dropIndex",
        table: request.table.id,
        index: request.index.name,
        cascade,
      };
    case "dropForeignKey":
      return { kind: "dropForeignKey", table: request.table.id, name: request.name };
    case "dropCheck":
      return { kind: "dropCheck", table: request.table.id, name: request.name };
    case "dropUser":
      return {
        kind: "access",
        change: { kind: "dropUser", user: request.user.id, release: cascade },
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

  if (request.kind === "dropIndex") {
    const { table, index } = request;
    const noun = index.primary ? "primary key" : "index";
    return {
      title: `Drop ${index.name}`,
      description: `This deletes the ${noun} ${index.name} of ${table.name}. The rows stay.`,
      actionLabel: index.primary ? "Drop Primary Key" : "Drop Index",
      confirmText: index.name,
      cascadeLabel: index.unique ? "Also drop the foreign keys that need it (CASCADE)" : null,
      done: `Dropped ${index.name}`,
    };
  }

  if (request.kind === "dropForeignKey") {
    const { table, name } = request;
    return {
      title: `Drop ${name}`,
      description: `This deletes the foreign key ${name} of ${table.name}. The columns and rows stay.`,
      actionLabel: "Drop Foreign Key",
      confirmText: name,
      cascadeLabel: null,
      done: `Dropped ${name}`,
    };
  }

  if (request.kind === "dropCheck") {
    const { table, name } = request;
    return {
      title: `Drop ${name}`,
      description: `This deletes the check ${name} of ${table.name}. The rows stay, and new ones no longer have to meet it.`,
      actionLabel: "Drop Check",
      confirmText: name,
      cascadeLabel: null,
      done: `Dropped ${name}`,
    };
  }

  if (request.kind === "dropUser") {
    const { name, role } = request.user;
    return {
      title: `Drop ${name}`,
      description: role
        ? `This deletes the role ${name}. Its members lose the permissions they have through it.`
        : `This deletes the user ${name}, who can then no longer log in.`,
      actionLabel: role ? "Drop Role" : "Drop User",
      confirmText: name,
      cascadeLabel:
        "First take back its permissions in this database and hand what it owns there to your user. It cannot be dropped while it has any.",
      done: `Dropped ${name}`,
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
