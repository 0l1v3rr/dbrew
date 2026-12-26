import type { ReferentialAction, StructureChange } from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import type {
  RelationSummary,
  StructureSupport,
  TableStructure,
} from "@/features/structure/api.ts";
import { describeAccessChange } from "@/features/users/access-model.ts";

export type TableColumn = TableStructure["columns"][number];

/** The form that is open on a structure tab. */
export type StructureForm =
  | { kind: "createTable"; schemaId: string }
  | { kind: "editTable"; table: RelationSummary }
  | { kind: "addColumn"; table: RelationSummary }
  | { kind: "editColumn"; table: RelationSummary; column: TableColumn }
  | { kind: "addIndex"; table: RelationSummary; structure: TableStructure }
  | { kind: "addForeignKey"; table: RelationSummary; structure: TableStructure }
  | { kind: "addCheck"; table: RelationSummary };

export type ColumnDraft = {
  name: string;
  dataType: string;
  nullable: boolean;
  default: string;
  autoIncrement: boolean;
  comment: string;
};

/** A column of a new table. `id` tells the rows apart while their names change. */
export type NewColumnDraft = ColumnDraft & { id: number; key: boolean };

type ColumnInput = Extract<StructureChange, { kind: "addColumn" }>["column"];

function filled(text: string): string | null {
  const trimmed = text.trim();
  return trimmed === "" ? null : trimmed;
}

export const emptyColumn: ColumnDraft = {
  name: "",
  dataType: "",
  nullable: true,
  default: "",
  autoIncrement: false,
  comment: "",
};

export function toColumnDraft(column: TableColumn): ColumnDraft {
  return {
    name: column.name,
    dataType: column.dataType,
    nullable: column.nullable,
    default: column.default ?? "",
    autoIncrement: false,
    comment: column.comment ?? "",
  };
}

/** The column as the driver takes it; null while its name or type is missing. */
export function toColumnInput(draft: ColumnDraft): ColumnInput | null {
  const name = filled(draft.name);
  const dataType = filled(draft.dataType);
  if (name === null || dataType === null) {
    return null;
  }
  return {
    name,
    dataType,
    nullable: draft.nullable,
    default: draft.autoIncrement ? null : filled(draft.default),
    autoIncrement: draft.autoIncrement,
    comment: filled(draft.comment),
  };
}

export function addColumnChange(table: string, draft: ColumnDraft): StructureChange | null {
  const column = toColumnInput(draft);
  return column && { kind: "addColumn", table, column };
}

function sameDraft(first: ColumnDraft, second: ColumnDraft): boolean {
  return (
    first.name === second.name &&
    first.dataType === second.dataType &&
    first.nullable === second.nullable &&
    first.default === second.default &&
    first.comment === second.comment
  );
}

/** What the draft changes about the column; null when that is nothing. */
export function editColumnChange(
  table: string,
  column: TableColumn,
  draft: ColumnDraft,
): StructureChange | null {
  const before = toColumnDraft(column);
  if (sameDraft(before, draft) || filled(draft.name) === null) {
    return null;
  }
  // What was not touched goes back as the database wrote it: SQLite knows columns without a type.
  const text = (key: "dataType" | "default" | "comment"): string | null =>
    draft[key] === before[key] ? column[key] : filled(draft[key]);
  const dataType = text("dataType");
  return dataType === null
    ? null
    : {
        kind: "editColumn",
        table,
        column: column.name,
        to: {
          name: draft.name.trim(),
          dataType,
          nullable: draft.nullable,
          default: text("default"),
          autoIncrement: false,
          comment: text("comment"),
        },
      };
}

export function createDatabaseChange(
  name: string,
  encoding: string | null,
  collation: string | null,
): StructureChange | null {
  const database = filled(name);
  return database === null ? null : { kind: "createDatabase", name: database, encoding, collation };
}

/** The first column of a new table: a key the database numbers, where it can. */
export function firstColumn(support: StructureSupport): NewColumnDraft {
  return {
    ...emptyColumn,
    id: 0,
    name: "id",
    dataType: support.types[0] ?? "",
    nullable: false,
    autoIncrement: support.autoIncrement,
    key: true,
  };
}

export function createTableChange(
  schema: string,
  name: string,
  comment: string,
  drafts: readonly NewColumnDraft[],
): StructureChange | null {
  const table = filled(name);
  const columns = drafts.flatMap((draft) => {
    const column = toColumnInput({ ...draft, nullable: draft.nullable && !draft.key });
    return column ? [column] : [];
  });
  if (table === null || columns.length === 0 || columns.length < drafts.length) {
    return null;
  }
  return {
    kind: "createTable",
    schema,
    name: table,
    comment: filled(comment),
    columns,
    primaryKey: drafts.filter((draft) => draft.key).map((draft) => draft.name.trim()),
  };
}

export function editTableChange(
  table: RelationSummary,
  name: string,
  comment: string,
): StructureChange | null {
  const next = filled(name);
  if (next === null || (next === table.name && comment === (table.comment ?? ""))) {
    return null;
  }
  return { kind: "editTable", table: table.id, name: next, comment: filled(comment) };
}

export type IndexKind = Extract<StructureChange, { kind: "addIndex" }>["index"]["kind"];

export function addIndexChange(
  table: string,
  kind: IndexKind,
  name: string,
  columns: readonly (string | null)[],
): StructureChange | null {
  const picked = columns.filter((column) => column !== null);
  const index = kind === "primary" ? "" : filled(name);
  if (index === null || picked.length === 0 || picked.length < columns.length) {
    return null;
  }
  return { kind: "addIndex", table, index: { name: index, kind, columns: picked } };
}

/** The name people give such a thing: "orders_customer_id_fkey". */
export function suggestName(
  table: string,
  columns: readonly (string | null)[],
  suffix: "idx" | "key" | "fkey",
): string {
  const picked = columns.filter((column) => column !== null);
  return picked.length === 0 ? "" : [table, ...picked, suffix].join("_");
}

/** A table a foreign key can point to. The label has the schema when there are several. */
export type KeyTarget = { id: string; label: string; columns: string[]; primaryKey: string[] };

function tablesOf(node: SchemaNode): SchemaNode[] {
  return node.kind === "table" ? [node] : (node.children ?? []).flatMap(tablesOf);
}

export function keyTargets(schema: readonly SchemaNode[]): KeyTarget[] {
  return schema.flatMap((node) =>
    tablesOf(node).map((table) => {
      const columns = (table.children ?? []).filter((child) => child.kind === "column");
      return {
        id: table.id,
        label: schema.length > 1 ? `${node.label}.${table.label}` : table.label,
        columns: columns.map((column) => column.label),
        primaryKey: columns
          .filter((column) => column.key === "primary")
          .map((column) => column.label),
      };
    }),
  );
}

/** A column of the table and the column it points to, as far as they are picked. */
export type KeyPair = { column: string | null; references: string | null };

/** The pairs for a table that was just picked: its primary key, with the columns picked so far. */
export function pairsFor(target: KeyTarget, pairs: readonly KeyPair[]): KeyPair[] {
  const references = target.primaryKey.length > 0 ? target.primaryKey : [null];
  return references.map((name, index) => ({
    column: pairs[index]?.column ?? null,
    references: name,
  }));
}

export function addForeignKeyChange(
  table: string,
  references: KeyTarget | null,
  name: string,
  pairs: readonly KeyPair[],
  onUpdate: ReferentialAction,
  onDelete: ReferentialAction,
): StructureChange | null {
  const columns = pairs.flatMap((pair) => (pair.column === null ? [] : [pair.column]));
  const referencedColumns = pairs.flatMap((pair) =>
    pair.references === null ? [] : [pair.references],
  );
  if (
    references === null ||
    pairs.length === 0 ||
    columns.length < pairs.length ||
    referencedColumns.length < pairs.length
  ) {
    return null;
  }
  return {
    kind: "addForeignKey",
    table,
    key: {
      name: filled(name),
      columns,
      references: references.id,
      referencedColumns,
      onUpdate,
      onDelete,
    },
  };
}

export function addCheckChange(
  table: string,
  name: string,
  condition: string,
): StructureChange | null {
  const sql = filled(condition);
  return sql === null ? null : { kind: "addCheck", table, name: filled(name), condition: sql };
}

/** The table to open after a change: the new one, or the open one under its new name. */
export function openedAfter(change: StructureChange, openTable: string | null): string | null {
  return change.kind === "createTable" ||
    (change.kind === "editTable" && change.table === openTable)
    ? change.name
    : null;
}

/** What the toast says after a form was saved. */
export function describeForm(change: StructureChange): string {
  switch (change.kind) {
    case "createDatabase":
    case "createTable":
      return `Created ${change.name}`;
    case "editTable":
      return `Saved ${change.name}`;
    case "addColumn":
      return `Added ${change.column.name}`;
    case "editColumn":
      return `Saved ${change.to.name}`;
    case "addIndex":
      return `Added ${change.index.name || "the Primary Key"}`;
    case "addForeignKey":
      return `Added ${change.key.name ?? "the Foreign Key"}`;
    case "addCheck":
      return `Added ${change.name ?? "the Check"}`;
    case "access":
      return describeAccessChange(change.change);
    case "drop":
    case "truncate":
    case "dropColumns":
    case "dropIndex":
    case "dropForeignKey":
    case "dropCheck":
      return "Changed the Structure";
  }
}
