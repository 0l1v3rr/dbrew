import { describe, expect, it } from "vitest";
import type { Engine, EngineInfo } from "@/bindings.gen.ts";
import { engines } from "@/engines.gen.ts";
import { toConnection } from "@/features/connections/to-connection.ts";
import {
  type ConnectionDraft,
  draftFromConnection,
  firstTabWithErrors,
  newDraft,
  parseDraft,
  SSH_PASSPHRASE,
  SSH_PASSWORD,
  type SshDraft,
} from "@/features/connection-dialog/connection-draft.ts";

function engine(id: Engine): EngineInfo {
  const found = engines.find((entry) => entry.id === id);
  if (!found) {
    throw new Error(`missing engine ${id}`);
  }
  return found;
}

const postgres = engine("postgres");
const sqlite = engine("sqlite");
const redis = engine("redis");

const warehouse: EngineInfo = {
  id: "postgres",
  label: "Warehouse",
  endpoint: { kind: "server", defaultPort: 443 },
  fields: [
    {
      key: "tls",
      label: "TLS",
      kind: {
        type: "choice",
        default: "require",
        options: [
          { value: "disable", label: "Disable" },
          { value: "require", label: "Require" },
        ],
      },
      required: false,
      placeholder: null,
      hint: null,
    },
    {
      key: "readOnly",
      label: "Read Only",
      kind: { type: "toggle", default: false },
      required: false,
      placeholder: null,
      hint: null,
    },
    {
      key: "fetchSize",
      label: "Fetch Size",
      kind: { type: "number", default: null, min: 1, max: 1000 },
      required: false,
      placeholder: null,
      hint: null,
    },
  ],
  authMethods: [
    {
      id: "password",
      label: "Password",
      fields: [
        {
          key: "user",
          label: "User",
          kind: { type: "text", default: "" },
          required: true,
          placeholder: null,
          hint: null,
        },
      ],
    },
    {
      id: "keyFile",
      label: "Key File",
      fields: [
        {
          key: "keyFile",
          label: "Key File",
          kind: { type: "file" },
          required: true,
          placeholder: null,
          hint: null,
        },
        {
          key: "token",
          label: "Token",
          kind: { type: "secret" },
          required: false,
          placeholder: null,
          hint: null,
        },
      ],
    },
  ],
  createsDatabases: false,
  managesUsers: false,
  language: "sql",
  comingSoon: false,
};

function draft(changes: Partial<ConnectionDraft> = {}): ConnectionDraft {
  return { ...newDraft(postgres, null), ...changes };
}

function withValues(
  info: EngineInfo,
  values: ConnectionDraft["values"],
  changes: Partial<ConnectionDraft> = {},
): ConnectionDraft {
  const base = newDraft(info, null);
  return { ...base, ...changes, values: { ...base.values, ...values } };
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
      authMethod: "password",
      values: { database: "postgres", user: "postgres" },
      saveSecrets: { password: true },
      projectId: "shop",
    });
  });

  it("has no authentication for engines without methods", () => {
    expect(newDraft(sqlite, null)).toMatchObject({ authMethod: null, values: {} });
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
        config: {
          endpoint: { kind: "server", host: "localhost", port: 54320, ssh: null },
          authMethod: "password",
          values: { database: "postgres", user: "postgres" },
          savedSecrets: ["password"],
        },
      },
    });
  });

  it("stores an empty name as no name", () => {
    expect(parseDraft(postgres, draft())).toMatchObject({ connection: { name: null } });
  });

  it("leaves empty optional fields out of the values", () => {
    const result = parseDraft(postgres, withValues(postgres, { database: " ", user: "" }));

    expect(result).toMatchObject({ connection: { config: { values: {} } } });
  });

  it("sends saved secrets separately from the settings", () => {
    const result = parseDraft(postgres, draft({ secrets: { password: "hunter2" } }));

    expect(result).toMatchObject({
      connection: { config: { values: { database: "postgres", user: "postgres" } } },
      secrets: { password: "hunter2" },
    });
  });

  it("does not send a secret the user chose not to save", () => {
    const result = parseDraft(
      postgres,
      draft({ secrets: { password: "hunter2" }, saveSecrets: { password: false } }),
    );

    expect(result).toMatchObject({ connection: { config: { savedSecrets: [] } } });
    expect(result).toHaveProperty("secrets", {});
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

  it("stores number fields as numbers", () => {
    const result = parseDraft(redis, withValues(redis, { database: " 3 " }));

    expect(result).toMatchObject({ connection: { config: { values: { database: 3 } } } });
  });

  it.each([
    ["-1", "Use 0 or more."],
    ["1.5", "Use 0 or more."],
    ["two", "Use 0 or more."],
  ])("rejects the Redis database %j", (database, message) => {
    expect(parseDraft(redis, withValues(redis, { database }))).toEqual({
      success: false,
      errors: { "field.database": message },
    });
  });

  it.each([
    [{ fetchSize: "1001", user: "dbrew" }, { "field.fetchSize": "Use 1 to 1000." }],
    [{ tls: "allow", user: "dbrew" }, { "field.tls": "Choose one of the options." }],
    [{ user: " " }, { "field.user": "User is required." }],
  ])("checks each field against its spec: %j", (values, errors) => {
    expect(parseDraft(warehouse, withValues(warehouse, values))).toEqual({
      success: false,
      errors,
    });
  });

  it("keeps choice and toggle values", () => {
    const result = parseDraft(
      warehouse,
      withValues(warehouse, { tls: "disable", readOnly: true, user: "dbrew" }),
    );

    expect(result).toMatchObject({
      connection: { config: { values: { tls: "disable", readOnly: true, user: "dbrew" } } },
    });
  });

  it("uses only the fields of the chosen authentication method", () => {
    const result = parseDraft(
      warehouse,
      withValues(
        warehouse,
        { user: "", keyFile: "~/key.json" },
        { authMethod: "keyFile", secrets: { token: "t0ken" } },
      ),
    );

    expect(result).toMatchObject({
      success: true,
      connection: {
        config: {
          authMethod: "keyFile",
          values: { keyFile: "~/key.json" },
          savedSecrets: ["token"],
        },
      },
      secrets: { token: "t0ken" },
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
          endpoint: {
            ssh: {
              host: "bastion",
              port: 22,
              username: "deploy",
              auth: { method: "publicKey", keyPath: "~/.ssh/key" },
            },
          },
          savedSecrets: ["password", SSH_PASSPHRASE],
        },
      },
    });
  });

  it("saves the SSH password with the other secrets", () => {
    const result = parseDraft(
      postgres,
      withSsh({ host: "bastion", username: "deploy", password: "ssh-secret" }),
    );

    expect(result).toMatchObject({
      connection: { config: { savedSecrets: ["password", SSH_PASSWORD] } },
      secrets: { [SSH_PASSWORD]: "ssh-secret" },
    });
  });

  it.each<[string, Partial<SshDraft>]>([
    ["Save is off", { saveCredentials: false }],
    ["the agent holds the key", { method: "agent" }],
  ])("saves no SSH secret when %s", (_, changes) => {
    const result = parseDraft(
      postgres,
      withSsh({ host: "bastion", username: "deploy", ...changes }),
    );

    expect(result).toMatchObject({ connection: { config: { savedSecrets: ["password"] } } });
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
    [{ "field.database": "x", "ssh.host": "x" }, "main"],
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
      aiAccess: "read",
      config: {
        endpoint: {
          kind: "server",
          host: "db.shop.internal",
          port: 5432,
          ssh: {
            host: "bastion",
            port: 2222,
            username: "deploy",
            auth: { method: "publicKey", keyPath: "~/.ssh/key" },
          },
        },
        authMethod: "password",
        values: { database: "shop", user: "readonly" },
        savedSecrets: ["password", SSH_PASSPHRASE],
      },
    });

    const result = parseDraft(postgres, draftFromConnection(postgres, connection, "shop"));

    expect(result).toMatchObject({
      success: true,
      connection: {
        projectId: "shop",
        name: "Shop",
        environment: "production",
        aiAccess: "read",
        config: connection.config,
      },
    });
  });

  it("shows numbers as text while editing", () => {
    const connection = toConnection({
      id: "c1",
      projectId: null,
      name: null,
      engine: "redis",
      environment: null,
      aiAccess: "read",
      config: {
        endpoint: { kind: "server", host: "cache", port: 6379, ssh: null },
        authMethod: "password",
        values: { database: 2 },
        savedSecrets: ["password"],
      },
    });

    expect(draftFromConnection(redis, connection, null)).toMatchObject({
      values: { database: "2", user: "" },
      saveSecrets: { password: true },
    });
  });

  it("turns Save off for an SSH secret the connection does not keep", () => {
    const connection = toConnection({
      id: "c1",
      projectId: null,
      name: null,
      engine: "postgres",
      environment: null,
      aiAccess: "read",
      config: {
        endpoint: {
          kind: "server",
          host: "db",
          port: 5432,
          ssh: { host: "bastion", port: 22, username: "deploy", auth: { method: "password" } },
        },
        authMethod: "password",
        values: {},
        savedSecrets: ["password"],
      },
    });

    expect(draftFromConnection(postgres, connection, null).ssh).toMatchObject({
      saveCredentials: false,
    });
  });
});
