import { z } from "zod";
import type {
  AiAccess,
  ConnectionConfig,
  Endpoint_Deserialize,
  EngineInfo,
  Environment,
  Field,
  FieldValue,
  SshAuth,
  SshTunnel,
} from "@/bindings.gen.ts";
import type { ConnectionInput, ConnectionSecrets } from "@/features/connections/api.ts";
import type { Connection } from "@/features/connections/types.ts";

export type SshMethod = SshAuth["method"];

export const SSH_PASSWORD = "ssh-password";
export const SSH_PASSPHRASE = "ssh-passphrase";

const sshSecrets: Record<SshMethod, string | null> = {
  password: SSH_PASSWORD,
  publicKey: SSH_PASSPHRASE,
  agent: null,
};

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

export type FieldDraft = string | boolean;

export type ConnectionDraft = {
  name: string;
  projectId: string | null;
  environment: Environment | null;
  aiAccess: AiAccess;
  host: string;
  port: string;
  path: string;
  authMethod: string | null;
  values: Record<string, FieldDraft>;
  secrets: Record<string, string>;
  saveSecrets: Record<string, boolean>;
  ssh: SshDraft;
};

export type DraftErrors = Partial<Record<string, string>>;

export type SettingsTab = "main" | "ssh";

export type ParsedDraft =
  | { success: true; connection: ConnectionInput; secrets: ConnectionSecrets }
  | { success: false; errors: DraftErrors };

export function fieldErrorKey(field: Field): string {
  return `field.${field.key}`;
}

export function activeFields(engine: EngineInfo, authMethod: string | null): Field[] {
  const method = engine.authMethods.find((entry) => entry.id === authMethod);
  return [...engine.fields, ...(method?.fields ?? [])];
}

function allFields(engine: EngineInfo): Field[] {
  return [...engine.fields, ...engine.authMethods.flatMap((method) => method.fields)];
}

function defaultValue(field: Field): FieldDraft | undefined {
  switch (field.kind.type) {
    case "text":
    case "choice":
    case "toggle":
      return field.kind.default;
    case "number":
      return field.kind.default == null ? "" : String(field.kind.default);
    case "file":
      return "";
    case "secret":
      return undefined;
  }
}

function emptyDraft(engine: EngineInfo, projectId: string | null): ConnectionDraft {
  const values: Record<string, FieldDraft> = {};
  const saveSecrets: Record<string, boolean> = {};
  for (const field of allFields(engine)) {
    const value = defaultValue(field);
    if (value === undefined) {
      saveSecrets[field.key] = true;
    } else {
      values[field.key] = value;
    }
  }
  return {
    name: "",
    projectId,
    environment: null,
    aiAccess: "read",
    host: "",
    port: "",
    path: "",
    authMethod: engine.authMethods[0]?.id ?? null,
    values,
    secrets: {},
    saveSecrets,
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
  const draft = emptyDraft(engine, projectId);
  if (engine.endpoint.kind === "file") {
    return draft;
  }
  return { ...draft, host: "localhost", port: String(engine.endpoint.defaultPort) };
}

export function draftFromConnection(
  engine: EngineInfo,
  connection: Connection,
  projectId: string | null,
): ConnectionDraft {
  const empty = emptyDraft(engine, projectId);
  const { config } = connection;
  const values = { ...empty.values };
  for (const [key, value] of Object.entries(config.values)) {
    values[key] = typeof value === "number" ? String(value) : value;
  }
  const saveSecrets = Object.fromEntries(
    Object.keys(empty.saveSecrets).map((key) => [key, config.savedSecrets.includes(key)]),
  );
  const draft = {
    ...empty,
    name: connection.name ?? "",
    environment: connection.environment ?? null,
    aiAccess: connection.aiAccess,
    authMethod: config.authMethod ?? empty.authMethod,
    values,
    saveSecrets,
  };
  const { endpoint } = config;
  if (endpoint.kind === "file") {
    return { ...draft, path: endpoint.path };
  }
  const ssh = endpoint.ssh ?? null;
  const sshSecret = ssh && sshSecrets[ssh.auth.method];
  return {
    ...draft,
    host: endpoint.host,
    port: String(endpoint.port),
    ssh: ssh
      ? {
          ...empty.ssh,
          enabled: true,
          host: ssh.host,
          port: String(ssh.port),
          username: ssh.username,
          method: ssh.auth.method,
          keyPath: ssh.auth.method === "publicKey" ? ssh.auth.keyPath : "",
          saveCredentials: sshSecret ? config.savedSecrets.includes(sshSecret) : true,
        }
      : empty.ssh,
  };
}

function required(label: string): z.ZodString {
  return z.string().trim().min(1, `${label} is required.`);
}

function rangeMessage(min: number | null | undefined, max: number | null | undefined): string {
  if (min != null && max != null) {
    return `Use ${String(min)} to ${String(max)}.`;
  }
  if (min != null) {
    return `Use ${String(min)} or more.`;
  }
  return max != null ? `Use ${String(max)} or less.` : "Use a whole number.";
}

function fieldSchema(field: Field): z.ZodType<FieldValue | undefined> {
  const { kind, label } = field;
  switch (kind.type) {
    case "text":
    case "file":
      return field.required
        ? required(label)
        : z
            .string()
            .trim()
            .transform((value) => value || undefined);
    case "number":
      return z
        .string()
        .trim()
        .transform((value, context) => {
          if (!value) {
            if (field.required) {
              context.addIssue({ code: "custom", message: `${label} is required.` });
            }
            return undefined;
          }
          const number = /^-?\d{1,9}$/.test(value) ? Number(value) : Number.NaN;
          const fits =
            Number.isInteger(number) &&
            (kind.min == null || number >= kind.min) &&
            (kind.max == null || number <= kind.max);
          if (!fits) {
            context.addIssue({ code: "custom", message: rangeMessage(kind.min, kind.max) });
          }
          return number;
        });
    case "choice":
      return z
        .string()
        .refine(
          (value) => kind.options.some((option) => option.value === value),
          "Choose one of the options.",
        );
    case "toggle":
      return z.boolean();
    case "secret":
      return z.undefined();
  }
}

const portSchema = z
  .string()
  .trim()
  .regex(/^\d{1,5}$/, "Use 1 to 65535.")
  .transform(Number)
  .refine((port) => port >= 1 && port <= 65535, "Use 1 to 65535.");

const serverSchema = z.object({ host: required("Host"), port: portSchema });

const fileSchema = z.object({ path: required("File path") });

const tunnelSchema = z.object({
  host: required("SSH host"),
  port: portSchema,
  username: required("SSH user"),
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

  let endpoint: Endpoint_Deserialize | undefined;
  let sshSecret: string | null = null;
  if (engine.endpoint.kind === "file") {
    const file = check(fileSchema, draft);
    endpoint = file && { kind: "file", ...file };
  } else {
    const server = check(serverSchema, draft);
    let ssh: SshTunnel | null | undefined = null;
    if (draft.ssh.enabled) {
      const tunnel = check(tunnelSchema, draft.ssh, "ssh.");
      const auth = check(sshAuthSchema, draft.ssh, "ssh.");
      ssh = tunnel && auth && { ...tunnel, auth };
      sshSecret = draft.ssh.saveCredentials ? sshSecrets[draft.ssh.method] : null;
    }
    endpoint = server && ssh !== undefined ? { kind: "server", ...server, ssh } : undefined;
  }

  const fields = activeFields(engine, draft.authMethod);
  const values: Record<string, FieldValue> = {};
  const savedSecrets: string[] = [];
  const secrets: ConnectionSecrets = {};
  for (const field of fields) {
    if (field.kind.type === "secret") {
      const secret = draft.secrets[field.key] ?? "";
      if (draft.saveSecrets[field.key]) {
        savedSecrets.push(field.key);
        if (secret) {
          secrets[field.key] = secret;
        }
      }
      continue;
    }
    const value = check(fieldSchema(field), draft.values[field.key], fieldErrorKey(field));
    if (value !== undefined) {
      values[field.key] = value;
    }
  }

  if (sshSecret) {
    savedSecrets.push(sshSecret);
    const secret = draft.ssh.method === "password" ? draft.ssh.password : draft.ssh.passphrase;
    if (secret) {
      secrets[sshSecret] = secret;
    }
  }

  if (Object.keys(errors).length > 0 || !endpoint) {
    return { success: false, errors };
  }
  const config: ConnectionConfig = {
    endpoint,
    authMethod: draft.authMethod,
    values,
    savedSecrets,
  };
  return {
    success: true,
    connection: {
      projectId: draft.projectId,
      name: draft.name.trim() || null,
      engine: engine.id,
      environment: draft.environment,
      aiAccess: draft.aiAccess,
      config,
    },
    secrets,
  };
}

export function firstTabWithErrors(errors: DraftErrors): SettingsTab {
  return Object.keys(errors).some((key) => !key.startsWith("ssh.")) ? "main" : "ssh";
}

export function secretHint(save: boolean, alreadySaved: boolean): string {
  if (!save) {
    return "You will be asked for it when connecting.";
  }
  return alreadySaved ? "Leave empty to keep the saved one." : "Stored in the system keychain.";
}
