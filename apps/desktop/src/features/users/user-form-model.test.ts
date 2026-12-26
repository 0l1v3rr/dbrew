import { describe, expect, it } from "vitest";
import type { DatabaseUser, UserSupport } from "@/features/users/api.ts";
import {
  createUserChange,
  editUserChange,
  emptyUser,
  limitError,
  toUserDraft,
} from "@/features/users/user-form-model.ts";

const postgres: UserSupport = { hosts: false, expiry: true, superuser: true, release: true };
const mysql: UserSupport = { hosts: true, expiry: false, superuser: false, release: false };

const app: DatabaseUser = {
  id: "app",
  name: "app",
  host: null,
  role: false,
  current: false,
  system: false,
  superuser: false,
  canLogIn: true,
  createDatabases: false,
  createUsers: false,
  expires: "2027-06-30 12:30:00+00",
  connectionLimit: 20,
  properties: [],
  memberOf: [],
  canEdit: true,
  canDrop: true,
  canGrant: true,
};

describe("createUserChange", () => {
  const draft = { ...emptyUser, name: " app ", password: "secret" };

  it("needs a name and a password", () => {
    expect(createUserChange({ ...draft, name: " " }, postgres)).toBeNull();
    expect(createUserChange({ ...draft, password: "" }, postgres)).toBeNull();
    expect(createUserChange({ ...draft, connectionLimit: "many" }, postgres)).toBeNull();
  });

  it("takes only what the engine knows", () => {
    const filled = { ...draft, expires: "2027-01-31", connectionLimit: "5" };

    expect(createUserChange(filled, postgres)).toMatchObject({
      change: { user: { name: "app", host: null, expires: "2027-01-31", connectionLimit: 5 } },
    });
    expect(createUserChange(filled, mysql)).toMatchObject({
      change: { user: { name: "app", host: "%", expires: null } },
    });
  });

  it("makes a role of a name alone, whatever was typed before", () => {
    const role = { ...draft, role: true, superuser: true, connectionLimit: "many" };

    expect(createUserChange(role, postgres)).toMatchObject({
      change: { user: { name: "app", role: true, password: null, superuser: false } },
    });
  });
});

describe("editUserChange", () => {
  it("is nothing until something changes", () => {
    expect(editUserChange(app, toUserDraft(app), postgres)).toBeNull();
  });

  it("keeps the password and the exact time that were not touched", () => {
    const draft = { ...toUserDraft(app), createDatabases: true };

    expect(editUserChange(app, draft, postgres)).toMatchObject({
      change: { user: "app", to: { password: null, expires: app.expires, createDatabases: true } },
    });
  });

  it("takes the end of the password away when the date is emptied", () => {
    const draft = { ...toUserDraft(app), expires: "" };

    expect(editUserChange(app, draft, postgres)).toMatchObject({
      change: { to: { expires: null } },
    });
  });
});

it.each([
  ["", true],
  ["1", true],
  [" 25 ", true],
  ["0", false],
  ["-1", false],
  ["1.5", false],
])("checks the limit %j", (text, valid) => {
  expect(limitError(text) === undefined).toBe(valid);
});
