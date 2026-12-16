import type { Connection as StoredConnection } from "@/bindings.gen.ts";
import { type Connection, environmentLabels } from "@/features/connections/types.ts";

export function fileName(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path;
}

export function defaultConnectionName(place: string, database: unknown): string {
  return typeof database === "string" && database.trim() ? database.trim() : place;
}

export function toConnection(stored: StoredConnection): Connection {
  const { config } = stored;
  const { endpoint } = config;
  const server = endpoint.kind === "server";
  return {
    id: stored.id,
    name: stored.name ?? undefined,
    engine: stored.engine,
    host: server ? `${endpoint.host}:${String(endpoint.port)}` : endpoint.path,
    database: defaultConnectionName(
      server ? endpoint.host : fileName(endpoint.path),
      config.values.database,
    ),
    environment: stored.environment
      ? { kind: stored.environment, label: environmentLabels[stored.environment] }
      : undefined,
    config,
    schema: [],
  };
}
