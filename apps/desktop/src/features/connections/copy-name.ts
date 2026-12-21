import { type Connection, connectionName } from "@/features/connections/types.ts";

export function copyName(connection: Connection, connections: Iterable<Connection>): string {
  const taken = new Set(Array.from(connections, connectionName));
  const base = `${connectionName(connection)} copy`;
  let name = base;
  for (let number = 2; taken.has(name); number++) {
    name = `${base} ${String(number)}`;
  }
  return name;
}
