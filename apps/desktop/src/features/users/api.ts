import { isTauri } from "@tauri-apps/api/core";
import {
  type AccessChange as AnyAccessChange,
  type AccessGrid_Serialize,
  commands,
  type GrantTarget,
  type StructureChange,
  type UserList_Serialize,
} from "@/bindings.gen.ts";
import { runQuery } from "@/features/query/api.ts";
import { demoTableAccess, demoUserAccess, demoUsers } from "@/features/users/demo-users.ts";

export type { GrantTarget };
export type AccessChange = AnyAccessChange;
export type UserList = UserList_Serialize;
export type UserSupport = UserList["support"];
export type DatabaseUser = UserList["users"][number];
export type AccessGrid = AccessGrid_Serialize;
export type AccessRow = AccessGrid["rows"][number];
export type AccessCell = AccessRow["cells"][number];
export type Privilege = AccessGrid["privileges"][number];

export async function loadUsers(connectionId: string): Promise<UserList> {
  return isTauri() ? commands.loadUsers(connectionId) : demoUsers;
}

/** What every user may do with a table or view. */
export async function loadTableAccess(connectionId: string, tableId: string): Promise<AccessGrid> {
  return isTauri() ? commands.loadTableAccess(connectionId, tableId) : demoTableAccess(tableId);
}

/** What a user may do in a schema, with what is above it and with each of its tables. */
export async function loadUserAccess(
  connectionId: string,
  userId: string,
  schemaId: string,
): Promise<AccessGrid> {
  return isTauri()
    ? commands.loadUserAccess(connectionId, userId, schemaId)
    : demoUserAccess(userId, schemaId);
}

function hasPassword(change: StructureChange): boolean {
  if (change.kind !== "access") {
    return false;
  }
  const { change: access } = change;
  return (
    (access.kind === "createUser" && access.user.password != null) ||
    (access.kind === "editUser" && access.to.password != null)
  );
}

/**
 * Runs the SQL the user read. A password is masked in it, so then Rust writes the statement again
 * with the password in it, and refuses when it is not the same one.
 */
export async function runAccessChange(
  connectionId: string,
  change: StructureChange,
  sql: string,
): Promise<void> {
  if (isTauri() && hasPassword(change)) {
    await commands.runPasswordChange(connectionId, crypto.randomUUID(), change, sql);
  } else {
    await runQuery(connectionId, crypto.randomUUID(), sql);
  }
}
