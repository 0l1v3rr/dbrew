import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast.tsx";
import * as api from "@/features/connections/api.ts";
import {
  type Connection,
  type ConnectionLayout,
  type Project,
  UNGROUPED,
} from "@/features/connections/types.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type ConnectionStore = {
  projects: Project[];
  connections: ReadonlyMap<string, Connection>;
  layout: ConnectionLayout;
  setProjects: React.Dispatch<React.SetStateAction<Project[]>>;
  setLayout: React.Dispatch<React.SetStateAction<ConnectionLayout>>;
  addProject: () => Promise<string>;
  updateProject: (id: string, changes: Partial<Omit<Project, "id">>) => void;
  reorderProjects: (projects: Project[]) => void;
  deleteProject: (id: string, withConnections: boolean) => void;
  saveLayout: (layout: ConnectionLayout) => void;
  moveConnection: (connectionId: string, groupId: string) => void;
  createConnection: (
    connection: api.ConnectionInput,
    secrets: api.ConnectionSecrets,
  ) => Promise<Connection>;
  updateConnection: (
    id: string,
    connection: api.ConnectionInput,
    secrets: api.ConnectionSecrets,
  ) => Promise<Connection>;
  deleteConnection: (id: string) => void;
};

export function useConnectionStore(): ConnectionStore {
  const [projects, setProjects] = useState<Project[]>([]);
  const [layout, setLayout] = useState<ConnectionLayout>({});
  const [connections, setConnections] = useState<ReadonlyMap<string, Connection>>(new Map());
  const queue = useRef(Promise.resolve());

  useEffect(() => {
    let active = true;
    api
      .loadWorkspace()
      .then((workspace) => {
        if (active) {
          setProjects(workspace.projects);
          setLayout(workspace.layout);
          setConnections(new Map(workspace.connections.map((entry) => [entry.id, entry])));
        }
      })
      .catch((error: unknown) => {
        toast.add({
          title: "Could not load your connections",
          description: errorMessage(error),
          type: "error",
        });
      });
    return () => {
      active = false;
    };
  }, []);

  function persist(task: () => Promise<void>, failure: string): void {
    queue.current = queue.current.then(task).catch((error: unknown) => {
      toast.add({ title: failure, description: errorMessage(error), type: "error" });
    });
  }

  function saveLayout(next: ConnectionLayout): void {
    persist(() => api.arrangeConnections(next), "Could not save the connection order");
  }

  return {
    projects,
    connections,
    layout,
    setProjects,
    setLayout,
    addProject: async () => {
      const project = await api.createProject("New Project");
      setProjects((current) => [...current, project]);
      setLayout((current) => ({ ...current, [project.id]: [] }));
      return project.id;
    },
    updateProject: (id, changes) => {
      const current = projects.find((project) => project.id === id);
      if (!current) {
        return;
      }
      const updated = { ...current, ...changes };
      setProjects(projects.map((project) => (project.id === id ? updated : project)));
      persist(() => api.updateProject(updated), "Could not save the project");
    },
    reorderProjects: (next) => {
      setProjects(next);
      persist(
        () => api.reorderProjects(next.map((project) => project.id)),
        "Could not save the project order",
      );
    },
    deleteProject: (id, withConnections) => {
      const removed = layout[id] ?? [];
      setProjects((current) => current.filter((project) => project.id !== id));
      setLayout((current) => {
        const next = Object.fromEntries(Object.entries(current).filter(([key]) => key !== id));
        next[UNGROUPED] = [...(next[UNGROUPED] ?? []), ...(withConnections ? [] : removed)];
        return next;
      });
      if (withConnections) {
        setConnections((current) => {
          const next = new Map(current);
          removed.forEach((connectionId) => next.delete(connectionId));
          return next;
        });
      }
      persist(() => api.deleteProject(id, withConnections), "Could not delete the project");
    },
    saveLayout,
    moveConnection: (connectionId, groupId) => {
      const next: ConnectionLayout = {};
      for (const [key, ids] of Object.entries(layout)) {
        next[key] = ids.filter((id) => id !== connectionId);
      }
      next[groupId] = [...(next[groupId] ?? []), connectionId];
      setLayout(next);
      saveLayout(next);
    },
    createConnection: async (input, secrets) => {
      const connection = await api.createConnection(input, secrets);
      const groupId = input.projectId ?? UNGROUPED;
      setConnections((current) => new Map(current).set(connection.id, connection));
      setLayout((current) => ({
        ...current,
        [groupId]: [...(current[groupId] ?? []), connection.id],
      }));
      return connection;
    },
    updateConnection: async (id, input, secrets) => {
      const saved = queue.current.then(() => api.updateConnection(id, input, secrets));
      queue.current = saved.then(
        () => undefined,
        () => undefined,
      );
      const updated = await saved;
      const groupId = input.projectId ?? UNGROUPED;
      setConnections((current) =>
        new Map(current).set(id, { ...updated, schema: current.get(id)?.schema ?? [] }),
      );
      setLayout((current) => {
        if (current[groupId]?.includes(id)) {
          return current;
        }
        const next: ConnectionLayout = {};
        for (const [key, ids] of Object.entries(current)) {
          next[key] = ids.filter((entry) => entry !== id);
        }
        next[groupId] = [...(next[groupId] ?? []), id];
        return next;
      });
      return updated;
    },
    deleteConnection: (id) => {
      setConnections((current) => {
        const next = new Map(current);
        next.delete(id);
        return next;
      });
      setLayout((current) =>
        Object.fromEntries(
          Object.entries(current).map(([key, ids]) => [key, ids.filter((entry) => entry !== id)]),
        ),
      );
      persist(() => api.deleteConnection(id), "Could not delete the connection");
    },
  };
}
