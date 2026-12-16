import { describe, expect, it } from "vitest";
import type { EngineInfo } from "@/bindings.gen.ts";
import { toConnection } from "@/features/connections/to-connection.ts";
import {
  type ConnectionDraft,
  draftFromConnection,
  firstTabWithErrors,
  newDraft,
  parseDraft,
  savedSecrets,
} from "@/features/connection-dialog/connection-draft.ts";

const postgres: EngineInfo = {
  id: "postgres",
  label: "PostgreSQL",
  endpoint: { kind: "server", port: 5432, username: "postgres", database: "postgres" },
};
const sqlite: EngineInfo = { id: "sqlite", label: "SQLite", endpoint: { kind: "file" } };

function draft(changes: Partial<ConnectionDraft> = {}): ConnectionDraft {
  return { ...newDraft(postgres, null), ...changes };
}

function withSsh(changes: Partial<ConnectionDraft["ssh"]>): ConnectionDraft {
  const base = draft();
  return { ...base, ssh: { ...base.ssh, enabled: true, ...changes } };
}

describe("newDraft", () => {
  it("starts from the defaults of the engine", () => {
    expect(newDraft(postgres, "shop")).toMatchObject({
      host: "localhost",
      port: "5432",
      database: "postgres",
      username: "postgres",
      projectId: "shop",
    });
  });
});

describe("parseDraft", () => {
  it("turns a valid server draft into a connection", () => {
    const result = parseDraft(postgres, draft({ name: " Shop ", port: " 54320 " }));

    expect(result).toMatchObject({
      success: true,
      connection: {
        name: "Shop",
        engine: "postgres",
        config: { kind: "server", host: "localhost", port: 54320, ssh: null },
      },
    });
  });

  it("stores an empty name as no name", () => {
    expect(parseDraft(postgres, draft())).toMatchObject({ connection: { name: null } });
  });

  it.each([
    ["0", "Use 1 to 65535."],
    ["65536", "Use 1 to 65535."],
    ["54a", "Use 1 to 65535."],
    ["", "Use 1 to 65535."],
  ])("rejects port %j", (port, message) => {
    expect(parseDraft(postgres, draft({ port }))).toEqual({
      success: false,
      errors: { port: message },
    });
  });

  it("requires a host", () => {
    expect(parseDraft(postgres, draft({ host: "  " }))).toEqual({
      success: false,
      errors: { host: "Host is required." },
    });
  });

  it("requires a file path for file engines", () => {
    expect(parseDraft(sqlite, newDraft(sqlite, null))).toEqual({
      success: false,
      errors: { path: "File path is required." },
    });
  });

  it("builds a public key tunnel", () => {
    const result = parseDraft(
      postgres,
      withSsh({ host: "bastion", username: "deploy", method: "publicKey", keyPath: "~/.ssh/key" }),
    );

    expect(result).toMatchObject({
      connection: {
        config: {
          ssh: {
            host: "bastion",
            port: 22,
            username: "deploy",
            auth: { method: "publicKey", keyPath: "~/.ssh/key" },
            saveCredentials: true,
          },
        },
      },
    });
  });

  it("reports every missing tunnel field under ssh", () => {
    const result = parseDraft(postgres, withSsh({ method: "publicKey" }));

    expect(result).toEqual({
      success: false,
      errors: {
        "ssh.host": "SSH host is required.",
        "ssh.username": "SSH user is required.",
        "ssh.keyPath": "Private key is required.",
      },
    });
  });

  it("ignores the tunnel fields while SSH is off", () => {
    const base = draft();

    expect(parseDraft(postgres, { ...base, ssh: { ...base.ssh, port: "x" } }).success).toBe(true);
  });
});

describe("firstTabWithErrors", () => {
  it.each([
    [{ host: "x", "ssh.host": "x" }, "main"],
    [{ "ssh.host": "x" }, "ssh"],
  ])("picks the first tab that has errors", (errors, tab) => {
    expect(firstTabWithErrors(errors)).toBe(tab);
  });
});

describe("draftFromConnection", () => {
  it("turns a saved connection back into the same input", () => {
    const connection = toConnection({
      id: "c1",
      projectId: "shop",
      name: "Shop",
      engine: "postgres",
      environment: "production",
      config: {
        kind: "server",
        host: "db.shop.internal",
        port: 5432,
        database: "shop",
        username: "readonly",
        savePassword: false,
        ssh: {
          host: "bastion",
          port: 2222,
          username: "deploy",
          auth: { method: "publicKey", keyPath: "~/.ssh/key" },
          saveCredentials: true,
        },
      },
    });

    const result = parseDraft(postgres, draftFromConnection(connection, "shop"));

    expect(result).toMatchObject({
      success: true,
      connection: {
        projectId: "shop",
        name: "Shop",
        environment: "production",
        config: connection.config,
      },
    });
  });
});

describe("savedSecrets", () => {
  it("lists only the secrets the config keeps in the keychain", () => {
    expect(
      savedSecrets({
        kind: "server",
        host: "db",
        port: 5432,
        database: "shop",
        username: "dbrew",
        savePassword: false,
        ssh: {
          host: "bastion",
          port: 22,
          username: "deploy",
          auth: { method: "publicKey", keyPath: "~/.ssh/key" },
          saveCredentials: true,
        },
      }),
    ).toEqual({ password: false, sshPassword: false, sshPassphrase: true });
  });
});
