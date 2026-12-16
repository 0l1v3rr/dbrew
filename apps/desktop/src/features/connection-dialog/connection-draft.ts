import { z } from "zod";
import type {
  ConnectionConfig,
  ConnectionConfig_Deserialize,
  EngineInfo,
  Environment,
  SshAuth,
  SshTunnel,
} from "@/bindings.gen.ts";
import type { ConnectionInput, ConnectionSecrets } from "@/features/connections/api.ts";
import type { Connection } from "@/features/connections/types.ts";

export type SshMethod = SshAuth["method"];

export type SshDraft = {
  enabled: boolean;
  host: string;
  port: string;
  username: string;
  method: SshMethod;
  password: string;
  keyPath: string;
  passphrase: string;
  saveCredentials: boolean;
};

export type ConnectionDraft = {
  name: string;
  projectId: string | null;
  environment: Environment | null;
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
  savePassword: boolean;
  path: string;
  ssh: SshDraft;
};

export type DraftErrors = Partial<Record<string, string>>;

export type SettingsTab = "main" | "ssh";

export type ParsedDraft =
  | { success: true; connection: ConnectionInput; secrets: ConnectionSecrets }
  | { success: false; errors: DraftErrors };

function emptyDraft(projectId: string | null): ConnectionDraft {
  return {
    name: "",
    projectId,
    environment: null,
    host: "",
    port: "",
    database: "",
    username: "",
    password: "",
    savePassword: true,
    path: "",
    ssh: {
      enabled: false,
      host: "",
      port: "22",
      username: "",
      method: "password",
      password: "",
      keyPath: "",
      passphrase: "",
      saveCredentials: true,
    },
  };
}

export function newDraft(engine: EngineInfo, projectId: string | null): ConnectionDraft {
  const draft = emptyDraft(projectId);
  if (engine.endpoint.kind === "file") {
    return draft;
  }
  const { port, database, username } = engine.endpoint;
  return { ...draft, host: "localhost", port: String(port), database, username };
}

export function draftFromConnection(
  connection: Connection,
  projectId: string | null,
): ConnectionDraft {
  const empty = emptyDraft(projectId);
  const { config } = connection;
  const draft = {
    ...empty,
    name: connection.name ?? "",
    environment: connection.environment?.kind ?? null,
  };
  if (config.kind === "file") {
    return { ...draft, path: config.path };
  }
  const ssh = config.ssh ?? null;
  return {
    ...draft,
    host: config.host,
    port: String(config.port),
    database: config.database,
    username: config.username,
    savePassword: config.savePassword,
    ssh: ssh
      ? {
          ...empty.ssh,
          enabled: true,
          host: ssh.host,
          port: String(ssh.port),
          username: ssh.username,
          method: ssh.auth.method,
          keyPath: ssh.auth.method === "publicKey" ? ssh.auth.keyPath : "",
          saveCredentials: ssh.saveCredentials,
        }
      : empty.ssh,
  };
}

function required(label: string): z.ZodString {
  return z.string().trim().min(1, `${label} is required.`);
}

const portSchema = z
  .string()
  .trim()
  .regex(/^\d{1,5}$/, "Use 1 to 65535.")
  .transform(Number)
  .refine((port) => port >= 1 && port <= 65535, "Use 1 to 65535.");

const serverSchema = z.object({
  host: required("Host"),
  port: portSchema,
  database: z.string().trim(),
  username: z.string().trim(),
  savePassword: z.boolean(),
});

const fileSchema = z.object({ path: required("File path") });

const tunnelSchema = z.object({
  host: required("SSH host"),
  port: portSchema,
  username: required("SSH user"),
  saveCredentials: z.boolean(),
});

const sshAuthSchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal("password") }),
  z.object({ method: z.literal("publicKey"), keyPath: required("Private key") }),
  z.object({ method: z.literal("agent") }),
]) satisfies z.ZodType<SshAuth>;

export function parseDraft(engine: EngineInfo, draft: ConnectionDraft): ParsedDraft {
  const errors: DraftErrors = {};

  function check<T>(schema: z.ZodType<T>, value: unknown, prefix = ""): T | undefined {
    const result = schema.safeParse(value);
    if (result.success) {
      return result.data;
    }
    for (const issue of result.error.issues) {
      errors[prefix + issue.path.join(".")] ??= issue.message;
    }
    return undefined;
  }

  let config: ConnectionConfig_Deserialize | undefined;
  if (engine.endpoint.kind === "file") {
    const file = check(fileSchema, draft);
    config = file && { kind: "file", ...file };
  } else {
    const server = check(serverSchema, draft);
    let ssh: SshTunnel | null | undefined = null;
    if (draft.ssh.enabled) {
      const tunnel = check(tunnelSchema, draft.ssh, "ssh.");
      const auth = check(sshAuthSchema, draft.ssh, "ssh.");
      ssh = tunnel && auth && { ...tunnel, auth };
    }
    config = server && ssh !== undefined ? { kind: "server", ...server, ssh } : undefined;
  }

  if (!config) {
    return { success: false, errors };
  }
  return {
    success: true,
    connection: {
      projectId: draft.projectId,
      name: draft.name.trim() || null,
      engine: engine.id,
      environment: draft.environment,
      config,
    },
    secrets: {
      password: draft.password || null,
      sshPassword: draft.ssh.password || null,
      sshPassphrase: draft.ssh.passphrase || null,
    },
  };
}

export function firstTabWithErrors(errors: DraftErrors): SettingsTab {
  return Object.keys(errors).some((key) => !key.startsWith("ssh.")) ? "main" : "ssh";
}

export type SavedSecrets = Record<keyof ConnectionSecrets, boolean>;

export const noSavedSecrets: SavedSecrets = {
  password: false,
  sshPassword: false,
  sshPassphrase: false,
};

export function savedSecrets(config: ConnectionConfig): SavedSecrets {
  if (config.kind === "file") {
    return noSavedSecrets;
  }
  const ssh = config.ssh?.saveCredentials ? config.ssh : null;
  return {
    password: config.savePassword,
    sshPassword: ssh?.auth.method === "password",
    sshPassphrase: ssh?.auth.method === "publicKey",
  };
}

export function secretHint(save: boolean, alreadySaved: boolean): string {
  if (!save) {
    return "You will be asked for it when connecting.";
  }
  return alreadySaved ? "Leave empty to keep the saved one." : "Stored in the system keychain.";
}
