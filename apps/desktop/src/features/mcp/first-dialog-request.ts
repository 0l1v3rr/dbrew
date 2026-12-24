import type { McpConnectionDraft } from "@/features/mcp/api.ts";
import { toConnection } from "@/features/connections/to-connection.ts";
import type { Connection, ConnectionDialogRequest } from "@/features/connections/types.ts";

/** The form for the draft that waits longest. One for a connection that is gone is passed over. */
export function firstDialogRequest(
  drafts: McpConnectionDraft[],
  connections: ReadonlyMap<string, Connection>,
): ConnectionDialogRequest | null {
  for (const { id, client, connectionId, connection, changes } of drafts) {
    const projectId = connection.projectId ?? null;
    const proposal = {
      id,
      client,
      connection: toConnection({ ...connection, id: connectionId ?? "" }),
      projectId,
      changes,
    };
    if (!connectionId) {
      return { kind: "new", engine: connection.engine, proposal };
    }
    const saved = connections.get(connectionId);
    if (saved) {
      return { kind: "edit", connection: saved, projectId, proposal };
    }
  }
  return null;
}
