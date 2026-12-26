import { describe, expect, it } from "vitest";
import {
  countEdits,
  describeCell,
  gatedUsers,
  grantChanges,
  isEditable,
  isTicked,
  noEdits,
  privilegeLabel,
  rowKey,
  setRolesChange,
  withEdit,
} from "@/features/users/access-model.ts";
import type { AccessCell, AccessGrid, AccessRow, DatabaseUser } from "@/features/users/api.ts";

function cell(privilege: string, values: Partial<AccessCell> = {}): AccessCell {
  return { privilege, granted: false, grantable: false, via: [], canChange: true, ...values };
}

function row(user: string, values: Partial<AccessRow> = {}): AccessRow {
  return {
    user,
    current: false,
    target: { kind: "table", table: "public.orders" },
    name: user,
    detail: null,
    gated: false,
    cells: [cell("SELECT", { granted: true }), cell("INSERT"), cell("DELETE")],
    ...values,
  };
}

const grid = (...rows: AccessRow[]): AccessGrid => ({ privileges: [], rows, gate: "public" });
const app = row("app");

const analyst: DatabaseUser = {
  id: "analyst",
  name: "analyst",
  host: null,
  role: false,
  current: false,
  system: false,
  superuser: false,
  canLogIn: true,
  createDatabases: false,
  createUsers: false,
  expires: null,
  connectionLimit: null,
  properties: [],
  memberOf: ["readonly"],
  canEdit: true,
  canDrop: true,
  canGrant: true,
};

describe("withEdit", () => {
  it("forgets an edit that goes back to what is saved", () => {
    const ticked = withEdit(noEdits, rowKey(app), "INSERT", true, false);
    const back = withEdit(ticked, rowKey(app), "INSERT", false, false);

    expect(countEdits(ticked)).toBe(1);
    expect(back.size).toBe(0);
  });

  it("leaves the edits of other rows as they are", () => {
    const first = withEdit(noEdits, "a", "SELECT", true, false);
    const second = withEdit(first, "b", "SELECT", true, false);

    expect(second.get("a")).toBe(first.get("a"));
  });
});

describe("grantChanges", () => {
  it("puts what is granted and what is taken away of a row into one change each", () => {
    let edits = withEdit(noEdits, rowKey(app), "SELECT", false, true);
    edits = withEdit(edits, rowKey(app), "INSERT", true, false);
    edits = withEdit(edits, rowKey(app), "DELETE", true, false);

    expect(grantChanges(grid(app, row("other")), edits)).toEqual([
      { user: "app", target: app.target, privileges: ["SELECT"], grant: false },
      { user: "app", target: app.target, privileges: ["INSERT", "DELETE"], grant: true },
    ]);
  });

  it("leaves out what the database has by now", () => {
    const edits = withEdit(noEdits, rowKey(app), "INSERT", true, false);
    const since = row("app", { cells: [cell("INSERT", { granted: true })] });

    expect(grantChanges(grid(since), edits)).toEqual([]);
  });
});

describe("gatedUsers", () => {
  const shutOut = row("app", { gated: true });
  const grant = { user: "app", target: shutOut.target, privileges: ["INSERT"], grant: true };

  it("finds who gets a table in a schema they cannot reach", () => {
    expect([...gatedUsers(grid(shutOut), [grant])]).toEqual(["app"]);
  });

  it("asks nothing when a permission is taken away or the user can reach the schema", () => {
    expect(gatedUsers(grid(shutOut), [{ ...grant, grant: false }]).size).toBe(0);
    expect(gatedUsers(grid(app), [grant]).size).toBe(0);
  });

  it("asks nothing when the schema is granted along", () => {
    const usage = {
      user: "app",
      target: { kind: "schema", schema: "public" } as const,
      privileges: ["USAGE"],
      grant: true,
    };

    expect(gatedUsers(grid(shutOut), [usage, grant]).size).toBe(0);
  });
});

describe("a cell", () => {
  it.each([
    ["nothing", cell("SELECT"), false, true],
    ["its own grant", cell("SELECT", { granted: true }), true, true],
    ["a role", cell("SELECT", { via: ["readonly"] }), true, false],
    ["both", cell("SELECT", { granted: true, via: ["readonly"] }), true, true],
    ["no right to change it", cell("SELECT", { granted: true, canChange: false }), true, false],
  ])("with %s", (_name, entry, ticked, editable) => {
    expect([isTicked(entry, undefined), isEditable(entry)]).toEqual([ticked, editable]);
  });

  it("stays ticked when only its own grant is taken away", () => {
    const both = cell("SELECT", { granted: true, via: ["readonly"] });

    expect(isTicked(both, new Map([["SELECT", false]]))).toBe(true);
  });

  it("says where a permission comes from", () => {
    expect(describeCell(cell("SELECT"))).toBeUndefined();
    expect(describeCell(cell("SELECT", { via: ["readonly", "PUBLIC"] }))).toBe(
      "Via readonly, PUBLIC",
    );
    expect(describeCell(cell("SELECT", { granted: true, grantable: true, via: ["owner"] }))).toBe(
      "Also via owner. May grant it to others",
    );
  });
});

describe("setRolesChange", () => {
  it("gives the ticked roles and takes the others away", () => {
    const edits = new Map([
      ["readonly", false],
      ["writers", true],
    ]);

    expect(setRolesChange(analyst, edits)).toEqual({
      kind: "access",
      change: { kind: "setRoles", user: "analyst", grant: ["writers"], revoke: ["readonly"] },
    });
  });

  it("is nothing when the user is in the roles already", () => {
    expect(setRolesChange(analyst, new Map([["readonly", true]]))).toBeNull();
    expect(setRolesChange(analyst, undefined)).toBeNull();
  });
});

it("writes a privilege like a column header", () => {
  expect(privilegeLabel("CREATE TEMPORARY TABLES")).toBe("Create Temporary Tables");
});
