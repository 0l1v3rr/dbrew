import type { AccessGrid_Serialize, UserList_Serialize } from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import { demoSchema } from "@/features/demo/demo-schema.ts";

type DatabaseUser = UserList_Serialize["users"][number];
type AccessRow = AccessGrid_Serialize["rows"][number];
type AccessCell = AccessRow["cells"][number];

function user(name: string, values: Partial<DatabaseUser> = {}): DatabaseUser {
  return {
    id: name,
    name,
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
    memberOf: [],
    canEdit: true,
    canDrop: true,
    canGrant: true,
    ...values,
  };
}

/** The users of the demo connections, which the browser build shows. */
export const demoUsers: UserList_Serialize = {
  canCreate: true,
  support: { hosts: false, expiry: true, superuser: true, release: true },
  users: [
    user("analyst", { memberOf: ["readonly"], expires: "2027-06-30 00:00:00+00" }),
    user("app", { connectionLimit: 20 }),
    user("readonly", { role: true, canLogIn: false }),
    user("shop", {
      current: true,
      superuser: true,
      createDatabases: true,
      createUsers: true,
      canDrop: false,
      canGrant: false,
    }),
  ],
};

const tablePrivileges = [
  { name: "SELECT", hint: "Read rows" },
  { name: "INSERT", hint: "Add rows" },
  { name: "UPDATE", hint: "Change rows" },
  { name: "DELETE", hint: "Delete rows" },
  { name: "TRUNCATE", hint: "Delete all rows at once" },
  { name: "REFERENCES", hint: "Create foreign keys that point here" },
  { name: "TRIGGER", hint: "Create triggers" },
];

const widerPrivileges = [
  { name: "USAGE", hint: "Reach what is in the schema" },
  { name: "CREATE", hint: "Create schemas in a database, tables in a schema" },
  { name: "CONNECT", hint: "Connect to the database" },
];

function cell(privilege: string, userId: string): AccessCell {
  const reads = privilege === "SELECT" || privilege === "USAGE" || privilege === "CONNECT";
  const writes = privilege === "INSERT" || privilege === "UPDATE";
  return {
    privilege,
    granted: (userId === "readonly" && reads) || (userId === "app" && (reads || writes)),
    grantable: false,
    via: userId === "shop" ? ["superuser"] : userId === "analyst" && reads ? ["readonly"] : [],
    canChange: true,
  };
}

function row(
  userId: string,
  target: AccessRow["target"],
  name: string,
  detail: string | null,
  privileges: readonly string[],
): AccessRow {
  return {
    user: userId,
    current: userId === "shop",
    target,
    name,
    detail,
    gated: false,
    cells: privileges.map((privilege) => cell(privilege, userId)),
  };
}

function relations(nodes: readonly SchemaNode[]): SchemaNode[] {
  return nodes.flatMap((node) =>
    node.kind === "table" || node.kind === "view" ? [node] : relations(node.children ?? []),
  );
}

const names = tablePrivileges.map((privilege) => privilege.name);

export function demoTableAccess(tableId: string): AccessGrid_Serialize {
  return {
    privileges: tablePrivileges,
    gate: tableId.split(".")[0] ?? null,
    rows: demoUsers.users.map((entry) =>
      row(
        entry.id,
        { kind: "table", table: tableId },
        entry.name,
        entry.role ? "Role" : null,
        names,
      ),
    ),
  };
}

export function demoUserAccess(userId: string, schemaId: string): AccessGrid_Serialize {
  const schema = demoSchema.find((node) => node.id === schemaId);
  return {
    privileges: [...tablePrivileges, ...widerPrivileges],
    gate: schemaId,
    rows: [
      row(userId, { kind: "database" }, "shop", "Database", ["CREATE", "CONNECT"]),
      row(userId, { kind: "schema", schema: schemaId }, schemaId, "Schema", ["USAGE", "CREATE"]),
      row(
        userId,
        { kind: "futureTables", schema: schemaId },
        "Future Tables",
        "Created by shop",
        names,
      ),
      ...relations(schema?.children ?? []).map((node) =>
        row(
          userId,
          { kind: "table", table: node.id },
          node.label,
          node.kind === "view" ? "View" : null,
          names,
        ),
      ),
    ],
  };
}
