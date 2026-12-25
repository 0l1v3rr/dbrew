import { isTauri } from "@tauri-apps/api/core";
import {
  type AiAccess,
  commands,
  events,
  type ConnectionSecrets,
  type ConnectionInput_Deserialize,
  type Field,
  type HostKey,
} from "@/bindings.gen.ts";
import {
  demoConnections,
  demoLayout,
  demoProjects,
} from "@/features/connections/demo-connections.ts";
import { toConnection } from "@/features/connections/to-connection.ts";
import { toSchemaNodes } from "@/features/connections/to-schema-nodes.ts";
import {
  type Connection,
  type ConnectionLayout,
  type Project,
  type SchemaNode,
  UNGROUPED,
} from "@/features/connections/types.ts";

export type ConnectionInput = ConnectionInput_Deserialize;
export type { ConnectionSecrets };

export type OpenResult =
  | { status: "connected"; schema: SchemaNode[] }
  | { status: "secretsNeeded"; fields: Field[] }
  | { status: "hostKeyNeeded"; hostKey: HostKey };

export const DESKTOP_ONLY = "Connecting to a database works only in the desktop app.";

export type Workspace = {
  projects: Project[];
  connections: Connection[];
  layout: ConnectionLayout;
};

export async function loadWorkspace(): Promise<Workspace> {
  if (!isTauri()) {
    return { projects: demoProjects, connections: demoConnections, layout: demoLayout };
  }

  const [projects, stored] = await Promise.all([
    commands.listProjects(),
    commands.listConnections(),
  ]);
  const layout: ConnectionLayout = { [UNGROUPED]: [] };
  for (const project of projects) {
    layout[project.id] = [];
  }
  for (const connection of stored) {
    (layout[connection.projectId ?? UNGROUPED] ??= []).push(connection.id);
  }
  return { projects, connections: stored.map(toConnection), layout };
}

/** Calls the listener when an AI client changed a project or added a connection. */
export async function onWorkspaceChanged(listener: () => void): Promise<() => void> {
  if (!isTauri()) {
    return () => undefined;
  }

  return events.workspaceChanged.listen(listener);
}

export async function createProject(name: string): Promise<Project> {
  if (!isTauri()) {
    return { id: crypto.randomUUID(), name, url: null, icon: null };
  }

  return commands.createProject(name);
}

export async function updateProject(project: Project): Promise<void> {
  if (isTauri()) {
    await commands.updateProject(project);
  }
}

export async function fetchProjectIcon(url: string): Promise<string> {
  if (!isTauri()) {
    throw new Error("Fetching a website icon works only in the desktop app.");
  }

  return commands.fetchProjectIcon(url);
}

export async function reorderProjects(ids: string[]): Promise<void> {
  if (isTauri()) {
    await commands.reorderProjects(ids);
  }
}

export async function deleteProject(id: string, withConnections: boolean): Promise<void> {
  if (isTauri()) {
    await commands.deleteProject(id, withConnections);
  }
}

export async function createConnection(
  connection: ConnectionInput,
  secrets: ConnectionSecrets,
): Promise<Connection> {
  if (!isTauri()) {
    return toConnection({ ...connection, id: crypto.randomUUID() });
  }

  return toConnection(await commands.createConnection(connection, secrets));
}

export async function updateConnection(
  id: string,
  connection: ConnectionInput,
  secrets: ConnectionSecrets,
): Promise<Connection> {
  if (!isTauri()) {
    return toConnection({ ...connection, id });
  }

  return toConnection(await commands.updateConnection(id, connection, secrets));
}

/**
 * Adds a connection to a database that was just created on the server of this one. Gives back its
 * id, or null when this connection shows the new database itself.
 */
export async function addDatabaseConnection(id: string, database: string): Promise<string | null> {
  if (!isTauri()) {
    throw new Error(DESKTOP_ONLY);
  }

  return commands.addDatabaseConnection(id, database);
}

export async function deleteConnection(id: string): Promise<void> {
  if (isTauri()) {
    await commands.deleteConnection(id);
  }
}

export async function setConnectionAiAccess(id: string, access: AiAccess): Promise<void> {
  if (isTauri()) {
    await commands.setConnectionAiAccess(id, access);
  }
}

export async function arrangeConnections(layout: ConnectionLayout): Promise<void> {
  if (isTauri()) {
    await commands.arrangeConnections(
      Object.entries(layout).map(([groupId, connectionIds]) => ({
        projectId: groupId === UNGROUPED ? null : groupId,
        connectionIds,
      })),
    );
  }
}

export async function connectionsToReconnect(): Promise<string[]> {
  return isTauri() ? commands.connectionsToReconnect() : [];
}

export async function loadSchema(id: string): Promise<SchemaNode[]> {
  if (!isTauri()) {
    throw new Error(DESKTOP_ONLY);
  }

  return toSchemaNodes(await commands.loadSchema(id));
}

export async function openConnection(
  id: string,
  secrets: ConnectionSecrets | null,
  trustedHostKey: string | null,
): Promise<OpenResult> {
  if (!isTauri()) {
    throw new Error(DESKTOP_ONLY);
  }

  const outcome = await commands.openConnection(id, secrets, trustedHostKey);
  if (outcome.status !== "connected") {
    return outcome;
  }
  return { status: "connected", schema: await loadSchema(id) };
}

export async function closeConnection(id: string): Promise<void> {
  if (isTauri()) {
    await commands.closeConnection(id);
  }
}
