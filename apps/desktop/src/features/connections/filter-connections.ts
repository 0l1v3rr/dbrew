import {
  type Connection,
  type ConnectionLayout,
  connectionName,
  type Project,
  UNGROUPED,
} from "@/features/connections/types.ts";

function connectionMatches(connection: Connection, query: string): boolean {
  return [connectionName(connection), connection.database, connection.host].some((value) =>
    value.toLowerCase().includes(query),
  );
}

export function filterConnections(
  layout: ConnectionLayout,
  projects: Project[],
  connections: ReadonlyMap<string, Connection>,
  filter: string,
): ConnectionLayout {
  const query = filter.trim().toLowerCase();
  if (!query) {
    return layout;
  }

  const result: ConnectionLayout = {};
  for (const [groupId, ids] of Object.entries(layout)) {
    const project = projects.find((entry) => entry.id === groupId);
    if (groupId !== UNGROUPED && project?.name.toLowerCase().includes(query)) {
      result[groupId] = ids;
      continue;
    }
    const matching = ids.filter((id) => {
      const connection = connections.get(id);
      return connection !== undefined && connectionMatches(connection, query);
    });
    if (matching.length > 0) {
      result[groupId] = matching;
    }
  }
  return result;
}
