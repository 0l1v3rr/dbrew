import type { StructureChange } from "@/bindings.gen.ts";
import type {
  AccessCell,
  AccessChange,
  AccessGrid,
  AccessRow,
  DatabaseUser,
} from "@/features/users/api.ts";

/** What the user ticked and did not run yet: by row, then by privilege or role. */
export type Edits = ReadonlyMap<string, ReadonlyMap<string, boolean>>;

export type RowEdits = ReadonlyMap<string, boolean>;

type GrantChange = Extract<AccessChange, { kind: "setGrants" }>["changes"][number];

export const noEdits: Edits = new Map();

export function rowKey(row: AccessRow): string {
  return JSON.stringify([row.user, row.target]);
}

/** The edits with one more. Setting what is saved already takes the edit away. */
export function withEdit(
  edits: Edits,
  row: string,
  name: string,
  value: boolean,
  saved: boolean,
): Edits {
  const next = new Map(edits);
  const rowEdits = new Map(edits.get(row));
  if (value === saved) {
    rowEdits.delete(name);
  } else {
    rowEdits.set(name, value);
  }
  if (rowEdits.size === 0) {
    next.delete(row);
  } else {
    next.set(row, rowEdits);
  }
  return next;
}

export function countEdits(edits: Edits): number {
  let count = 0;
  for (const row of edits.values()) {
    count += row.size;
  }
  return count;
}

/** Whether the box can be ticked: not for what the user has anyway and nobody granted here. */
export function isEditable(cell: AccessCell): boolean {
  return cell.canChange && (cell.granted || cell.via.length === 0);
}

export function isTicked(cell: AccessCell, edits: RowEdits | undefined): boolean {
  return (edits?.get(cell.privilege) ?? cell.granted) || cell.via.length > 0;
}

/** A permission with the row it is in. */
export type CellRef = { row: AccessRow; cell: AccessCell };

export function cellsOf(rows: readonly AccessRow[]): CellRef[] {
  return rows.flatMap((row) => row.cells.map((cell) => ({ row, cell })));
}

/** What one box for all of the cells shows. */
export function tickState(
  cells: readonly CellRef[],
  edits: Edits,
): { all: boolean; some: boolean; editable: boolean } {
  const ticked = cells.filter(({ row, cell }) => isTicked(cell, edits.get(rowKey(row)))).length;
  return {
    all: ticked > 0 && ticked === cells.length,
    some: ticked > 0 && ticked < cells.length,
    editable: cells.some(({ cell }) => isEditable(cell)),
  };
}

/** The edits with every cell that can be changed set to the value. */
export function withAll(edits: Edits, cells: readonly CellRef[], value: boolean): Edits {
  const rows = new Map<string, Map<string, boolean>>();
  for (const { row, cell } of cells) {
    const key = rowKey(row);
    const rowEdits = rows.get(key) ?? new Map(edits.get(key));
    rows.set(key, rowEdits);
    if (isEditable(cell) && value !== cell.granted) {
      rowEdits.set(cell.privilege, value);
    } else {
      rowEdits.delete(cell.privilege);
    }
  }
  return new Map([...edits, ...rows].filter(([, rowEdits]) => rowEdits.size > 0));
}

/** The edits as the driver takes them. What the database has by now is left out. */
export function grantChanges(grid: AccessGrid, edits: Edits): GrantChange[] {
  return grid.rows.flatMap((row) => {
    const rowEdits = edits.get(rowKey(row));
    if (!rowEdits) {
      return [];
    }
    return [false, true].flatMap((grant) => {
      const privileges = row.cells
        .filter((cell) => rowEdits.get(cell.privilege) === grant && cell.granted !== grant)
        .map((cell) => cell.privilege);
      return privileges.length === 0
        ? []
        : [{ user: row.user, target: row.target, privileges, grant }];
    });
  });
}

/** The users who get a permission on a table in a schema they cannot reach. */
export function gatedUsers(grid: AccessGrid, changes: readonly GrantChange[]): Set<string> {
  const gated = new Set(grid.rows.filter((row) => row.gated).map((row) => row.user));
  const opened = changes.some(
    (change) =>
      change.grant && change.target.kind === "schema" && change.privileges.includes("USAGE"),
  );
  return new Set(
    opened
      ? []
      : changes
          .filter(
            (change) =>
              change.grant &&
              (change.target.kind === "table" || change.target.kind === "futureTables") &&
              gated.has(change.user),
          )
          .map((change) => change.user),
  );
}

export function isTableRow(row: AccessRow): boolean {
  return row.target.kind === "table";
}

/** "CREATE VIEW" as a column header: "Create View". */
export function privilegeLabel(name: string): string {
  return name.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/** What the box of a cell says when the pointer rests on it. */
export function describeCell(cell: AccessCell): string | undefined {
  const notes: string[] = [];
  if (cell.via.length > 0) {
    notes.push(`${cell.granted ? "Also via" : "Via"} ${cell.via.join(", ")}`);
  }
  if (cell.grantable) {
    notes.push("May grant it to others");
  }
  if (!cell.canChange) {
    notes.push("Your database user may not change this");
  }
  return notes.length === 0 ? undefined : notes.join(". ");
}

export function userLabel(user: Pick<DatabaseUser, "name" | "host">): string {
  return user.host === null ? user.name : `${user.name}@${user.host}`;
}

/** "1 role", "2 roles". */
export function plural(count: number, one: string, many: string): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

/** What the toast says after a change to users or permissions ran. */
export function describeAccessChange(change: AccessChange): string {
  switch (change.kind) {
    case "createUser":
      return `Created ${change.user.name}`;
    case "editUser":
      return `Saved ${change.to.name}`;
    case "dropUser":
      return "Dropped the User";
    case "setGrants": {
      const count = change.changes.reduce((sum, entry) => sum + entry.privileges.length, 0);
      return `Changed ${plural(count, "Permission", "Permissions")}`;
    }
    case "setRoles":
      return `Changed ${plural(change.grant.length + change.revoke.length, "Role", "Roles")}`;
  }
}

/** The roles the edits give and take away; null when that is nothing. */
export function setRolesChange(
  user: DatabaseUser,
  edits: RowEdits | undefined,
): StructureChange | null {
  const picked = (value: boolean): string[] =>
    [...(edits ?? [])]
      .filter(([role, on]) => on === value && user.memberOf.includes(role) !== value)
      .map(([role]) => role);
  const grant = picked(true);
  const revoke = picked(false);
  return grant.length + revoke.length === 0
    ? null
    : { kind: "access", change: { kind: "setRoles", user: user.id, grant, revoke } };
}
