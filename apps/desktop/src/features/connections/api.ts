import { isTauri } from "@tauri-apps/api/core";
import {
  commands,
  type ConnectionSecrets_Deserialize,
  type ConnectionInput_Deserialize,
} from "@/bindings.gen.ts";
import {
  demoConnections,
  demoLayout,
  demoProjects,
} from "@/features/connections/demo-connections.ts";
import { toConnection } from "@/features/connections/to-connection.ts";
import {
  type Connection,
  type ConnectionLayout,
  type Project,
  UNGROUPED,
} from "@/features/connections/types.ts";

export type ConnectionInput = ConnectionInput_Deserialize;
export type ConnectionSecrets = ConnectionSecrets_Deserialize;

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

export async function deleteConnection(id: string): Promise<void> {
  if (isTauri()) {
    await commands.deleteConnection(id);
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
