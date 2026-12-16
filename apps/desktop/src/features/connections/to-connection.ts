import type { Connection as StoredConnection } from "@/bindings.gen.ts";
import { type Connection, environmentLabels } from "@/features/connections/types.ts";

function fileName(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path;
}

export function toConnection(stored: StoredConnection): Connection {
  const { config } = stored;
  return {
    id: stored.id,
    name: stored.name ?? undefined,
    engine: stored.engine,
    host: config.kind === "server" ? `${config.host}:${String(config.port)}` : config.path,
    database: config.kind === "server" ? config.database : fileName(config.path),
    environment: stored.environment
      ? { kind: stored.environment, label: environmentLabels[stored.environment] }
      : undefined,
    config,
    schema: [],
  };
}
