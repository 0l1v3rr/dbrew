import { useMemo, useState } from "react";
import {
  demoConnections,
  demoLayout,
  demoProjects,
} from "@/features/connections/demo-connections.ts";
import {
  type Connection,
  type ConnectionLayout,
  type Project,
  UNGROUPED,
} from "@/features/connections/types.ts";

export type ConnectionStore = {
  projects: Project[];
  connections: ReadonlyMap<string, Connection>;
  layout: ConnectionLayout;
  setProjects: React.Dispatch<React.SetStateAction<Project[]>>;
  setLayout: React.Dispatch<React.SetStateAction<ConnectionLayout>>;
  addProject: () => string;
  updateProject: (id: string, changes: Partial<Omit<Project, "id">>) => void;
  deleteProject: (id: string, withConnections: boolean) => void;
  moveConnection: (connectionId: string, groupId: string) => void;
};

export function useConnectionStore(): ConnectionStore {
  const [projects, setProjects] = useState(demoProjects);
  const [layout, setLayout] = useState(demoLayout);
  const connections = useMemo(
    () => new Map(demoConnections.map((connection) => [connection.id, connection])),
    [],
  );

  return {
    projects,
    connections,
    layout,
    setProjects,
    setLayout,
    addProject: () => {
      const id = crypto.randomUUID();
      setProjects((current) => [...current, { id, name: "New Project" }]);
      setLayout((current) => ({ ...current, [id]: [] }));
      return id;
    },
    updateProject: (id, changes) => {
      setProjects((current) =>
        current.map((project) => (project.id === id ? { ...project, ...changes } : project)),
      );
    },
    deleteProject: (id, withConnections) => {
      setProjects((current) => current.filter((project) => project.id !== id));
      setLayout(({ [id]: removed = [], ...rest }) => ({
        ...rest,
        [UNGROUPED]: [...(rest[UNGROUPED] ?? []), ...(withConnections ? [] : removed)],
      }));
    },
    moveConnection: (connectionId, groupId) => {
      setLayout((current) => {
        const next: ConnectionLayout = {};
        for (const [key, ids] of Object.entries(current)) {
          next[key] = ids.filter((id) => id !== connectionId);
        }
        next[groupId] = [...(next[groupId] ?? []), connectionId];
        return next;
      });
    },
  };
}
