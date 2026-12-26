import type { StructureChange } from "@/bindings.gen.ts";
import type { AccessChange, DatabaseUser, UserSupport } from "@/features/users/api.ts";

type UserInput = Extract<AccessChange, { kind: "createUser" }>["user"];

/** A user as it is typed in. */
export type UserDraft = {
  name: string;
  host: string;
  role: boolean;
  password: string;
  canLogIn: boolean;
  /** A day, as a date input writes it: "2027-01-31". */
  expires: string;
  connectionLimit: string;
  createDatabases: boolean;
  createUsers: boolean;
  superuser: boolean;
};

export const emptyUser: UserDraft = {
  name: "",
  host: "%",
  role: false,
  password: "",
  canLogIn: true,
  expires: "",
  connectionLimit: "",
  createDatabases: false,
  createUsers: false,
  superuser: false,
};

function day(time: string | null): string {
  return time?.slice(0, 10) ?? "";
}

export function toUserDraft(user: DatabaseUser): UserDraft {
  return {
    name: user.name,
    host: user.host ?? "",
    role: user.role,
    password: "",
    canLogIn: user.canLogIn,
    expires: day(user.expires),
    connectionLimit: user.connectionLimit?.toString() ?? "",
    createDatabases: user.createDatabases,
    createUsers: user.createUsers,
    superuser: user.superuser,
  };
}

/** What is wrong with a limit; undefined when it is one or empty. */
export function limitError(text: string): string | undefined {
  return text.trim() === "" || /^[1-9]\d{0,8}$/.test(text.trim())
    ? undefined
    : "A whole number from 1, or empty for no limit.";
}

function toUserInput(draft: UserDraft, support: UserSupport): UserInput {
  const limit = draft.connectionLimit.trim();
  return {
    name: draft.name.trim(),
    host: support.hosts ? draft.host.trim() || "%" : null,
    role: draft.role,
    password: draft.password === "" ? null : draft.password,
    canLogIn: draft.canLogIn,
    expires: support.expiry && draft.expires !== "" ? draft.expires : null,
    connectionLimit: limit === "" ? null : Number(limit),
    createDatabases: draft.createDatabases,
    createUsers: draft.createUsers,
    superuser: draft.superuser,
  };
}

/** The new user; null while its name or password is missing. A role has no password. */
export function createUserChange(draft: UserDraft, support: UserSupport): StructureChange | null {
  if (
    draft.name.trim() === "" ||
    (!draft.role && (draft.password === "" || limitError(draft.connectionLimit) !== undefined))
  ) {
    return null;
  }
  const user = draft.role
    ? toUserInput({ ...emptyUser, name: draft.name, role: true, canLogIn: false }, support)
    : toUserInput(draft, support);
  return { kind: "access", change: { kind: "createUser", user } };
}

/** What the draft changes about the user; null when that is nothing. */
export function editUserChange(
  user: DatabaseUser,
  draft: UserDraft,
  support: UserSupport,
): StructureChange | null {
  const before = toUserDraft(user);
  const changed = JSON.stringify({ ...draft, name: draft.name.trim() }) !== JSON.stringify(before);
  if (!changed || draft.name.trim() === "" || limitError(draft.connectionLimit) !== undefined) {
    return null;
  }
  const to = toUserInput(draft, support);
  // A time that was not touched goes back as the database wrote it, not as its day.
  const expires = draft.expires === before.expires ? user.expires : to.expires;
  const host = user.host === null ? null : to.host;
  return {
    kind: "access",
    change: { kind: "editUser", user: user.id, to: { ...to, expires, host } },
  };
}
