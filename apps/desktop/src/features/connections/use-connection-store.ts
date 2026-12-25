import { useCallback, useEffect, useRef, useState } from "react";
import type { AiAccess } from "@/bindings.gen.ts";
import { toast } from "@/components/ui/toast.tsx";
import * as api from "@/features/connections/api.ts";
import { addToLayout } from "@/features/connections/add-to-layout.ts";
import { copyName } from "@/features/connections/copy-name.ts";
import {
  type Connection,
  type ConnectionLayout,
  type HostKeyRequest,
  type Project,
  type SecretRequest,
  UNGROUPED,
} from "@/features/connections/types.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type ConnectionStore = {
  projects: Project[];
  connections: ReadonlyMap<string, Connection>;
  layout: ConnectionLayout;
  loaded: boolean;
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
  duplicateConnection: (id: string) => Promise<void>;
  /** Shows a database that was just created: gives back the connection that has it. */
  addDatabase: (id: string, database: string) => Promise<string>;
  updateConnection: (
    id: string,
    connection: api.ConnectionInput,
    secrets: api.ConnectionSecrets,
  ) => Promise<Connection>;
  deleteConnection: (id: string) => void;
  setAiAccess: (id: string, access: AiAccess) => void;
  secretRequest: SecretRequest | null;
  hostKeyRequest: HostKeyRequest | null;
  restoredIds: readonly string[];
  connect: (id: string, secrets?: api.ConnectionSecrets, trustedHostKey?: string) => Promise<void>;
  disconnect: (id: string) => void;
  refresh: (id: string) => Promise<void>;
  dismissSecretRequest: () => void;
  dismissHostKeyRequest: () => void;
};

type ConnectOptions = {
  secrets?: api.ConnectionSecrets;
  trustedHostKey?: string;
  ask: boolean;
};

export function useConnectionStore(): ConnectionStore {
  const [projects, setProjects] = useState<Project[]>([]);
  const [layout, setLayout] = useState<ConnectionLayout>({});
  const [connections, setConnections] = useState<ReadonlyMap<string, Connection>>(new Map());
  const [secretRequest, setSecretRequest] = useState<SecretRequest | null>(null);
  const [hostKeyRequest, setHostKeyRequest] = useState<HostKeyRequest | null>(null);
  const [restoredIds, setRestoredIds] = useState<readonly string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const queue = useRef(Promise.resolve());

  const patch = useCallback((id: string, changes: Partial<Connection>): void => {
    setConnections((current) => {
      const connection = current.get(id);
      return connection ? new Map(current).set(id, { ...connection, ...changes }) : current;
    });
  }, []);

  const open = useCallback(
    async (id: string, { secrets, trustedHostKey, ask }: ConnectOptions): Promise<void> => {
      patch(id, { status: "connecting", error: undefined });
      try {
        const result = await api.openConnection(id, secrets ?? null, trustedHostKey ?? null);
        if (result.status === "connected") {
          patch(id, { status: "connected", schema: result.schema });
          return;
        }
        patch(id, { status: "disconnected" });
        if (!ask) {
          return;
        }
        if (result.status === "secretsNeeded") {
          setSecretRequest({ connectionId: id, fields: result.fields });
        } else {
          setHostKeyRequest({ connectionId: id, hostKey: result.hostKey, secrets });
        }
      } catch (error) {
        patch(id, { status: "failed", error: errorMessage(error), schema: [] });
      }
    },
    [patch],
  );

  useEffect(() => {
    let active = true;
    const isActive = (): boolean => active;
    api
      .loadWorkspace()
      .then(async (workspace) => {
        if (!isActive()) {
          return;
        }
        setProjects(workspace.projects);
        setLayout(workspace.layout);
        setConnections(new Map(workspace.connections.map((entry) => [entry.id, entry])));
        setLoaded(true);
        const ids = await api.connectionsToReconnect();
        if (isActive()) {
          setRestoredIds(ids);
          ids.forEach((id) => void open(id, { ask: false }));
        }
      })
      .catch((error: unknown) => {
        if (isActive()) {
          toast.add({
            title: "Could not load your connections",
            description: errorMessage(error),
            type: "error",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [open]);

  /** Adds what is new in the store and keeps the state of what is already here. */
  const reload = useCallback((): Promise<void> => {
    // After the edits that are still being saved, or the list would bring back old values.
    queue.current = queue.current
      .then(api.loadWorkspace)
      .then((next) => {
        setProjects(next.projects);
        setConnections(
          (current) =>
            new Map([...next.connections.map((entry) => [entry.id, entry] as const), ...current]),
        );
        setLayout((current) => addToLayout(current, next.layout));
      })
      .catch(() => undefined);
    return queue.current;
  }, []);

  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;

    api
      .onWorkspaceChanged(() => void reload())
      .then(
        (unlisten) => {
          if (active) {
            stop = unlisten;
          } else {
            unlisten();
          }
        },
        () => undefined,
      );
    return () => {
      active = false;
      stop?.();
    };
  }, [reload]);

  async function refresh(id: string): Promise<void> {
    patch(id, { status: "connecting" });
    try {
      patch(id, { status: "connected", schema: await api.loadSchema(id) });
    } catch (error) {
      patch(id, { status: "connected" });
      toast.add({
        title: "Could not refresh the connection",
        description: errorMessage(error),
        type: "error",
      });
    }
  }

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
    loaded,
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
      const opened = withConnections
        ? removed.filter((entry) => connections.get(entry)?.status === "connected")
        : [];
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
      persist(async () => {
        await Promise.all(opened.map(api.closeConnection));
        await api.deleteProject(id, withConnections);
      }, "Could not delete the project");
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
    duplicateConnection: async (id) => {
      const original = connections.get(id);
      if (!original) {
        return;
      }
      const groupId = Object.keys(layout).find((key) => layout[key]?.includes(id)) ?? UNGROUPED;
      const copy = await api.createConnection(
        {
          projectId: groupId === UNGROUPED ? null : groupId,
          name: copyName(original, connections.values()),
          engine: original.engine,
          environment: original.environment ?? null,
          aiAccess: original.aiAccess,
          config: { ...original.config, savedSecrets: [] },
        },
        {},
      );
      const ids = layout[groupId] ?? [];
      const after = ids.indexOf(id) + 1;
      const next = {
        ...layout,
        [groupId]: [...ids.slice(0, after), copy.id, ...ids.slice(after)],
      };
      setConnections((current) => new Map(current).set(copy.id, copy));
      setLayout(next);
      saveLayout(next);
    },
    addDatabase: async (id, database) => {
      const adding = queue.current.then(() => api.addDatabaseConnection(id, database));
      queue.current = adding.then(
        () => undefined,
        () => undefined,
      );
      const added = await adding;
      if (added === null) {
        await refresh(id);
        return id;
      }
      await reload();
      setRestoredIds([added]);
      void open(added, { ask: true });
      return added;
    },
    updateConnection: async (id, input, secrets) => {
      const saved = queue.current.then(() => api.updateConnection(id, input, secrets));
      queue.current = saved.then(
        () => undefined,
        () => undefined,
      );
      const updated = await saved;
      const groupId = input.projectId ?? UNGROUPED;
      const previous = connections.get(id);
      setConnections((current) =>
        new Map(current).set(id, {
          ...updated,
          schema: previous?.schema ?? [],
          status: previous?.status ?? "disconnected",
          error: previous?.error,
        }),
      );
      if (previous?.status === "connected" || previous?.status === "failed") {
        void open(id, { ask: true });
      }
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
    setAiAccess: (id, access) => {
      patch(id, { aiAccess: access });
      persist(() => api.setConnectionAiAccess(id, access), "Could not save the AI access");
    },
    secretRequest,
    restoredIds,
    hostKeyRequest,
    connect: (id, secrets, trustedHostKey) => open(id, { secrets, trustedHostKey, ask: true }),
    disconnect: (id) => {
      patch(id, { status: "disconnected", error: undefined, schema: [] });
      persist(() => api.closeConnection(id), "Could not disconnect");
    },
    refresh,
    dismissSecretRequest: () => {
      setSecretRequest(null);
    },
    dismissHostKeyRequest: () => {
      setHostKeyRequest(null);
    },
  };
}
