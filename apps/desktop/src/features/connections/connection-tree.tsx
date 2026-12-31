import { PointerActivationConstraints, PointerSensor } from "@dnd-kit/dom";
import { move } from "@dnd-kit/helpers";
import { DragDropProvider } from "@dnd-kit/react";
import { useMemo, useRef, useState } from "react";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { ConnectionItem } from "@/features/connections/connection-item.tsx";
import { DeleteProjectDialog } from "@/features/connections/delete-project-dialog.tsx";
import { filterConnections } from "@/features/connections/filter-connections.ts";
import { ProjectGroup } from "@/features/connections/project-group.tsx";
import {
  type Connection,
  connectionName,
  type NewConnectionRequest,
  type Project,
  type SchemaNode,
  type TableSelection,
  UNGROUPED,
} from "@/features/connections/types.ts";
import { UngroupedConnections } from "@/features/connections/ungrouped-connections.tsx";
import type { ConnectionStore } from "@/features/connections/use-connection-store.ts";
import { errorMessage } from "@/lib/error-message.ts";

const sensors = [
  PointerSensor.configure({
    activationConstraints: [new PointerActivationConstraints.Distance({ value: 5 })],
  }),
];

export type ConnectionTreeProps = {
  store: ConnectionStore;
  filter: string;
  selection: TableSelection | null;
  onActivateConnection: (connection: Connection) => void;
  onOpenNode: (connection: Connection, node: SchemaNode) => void;
  onNewQuery: (connection: Connection, node?: SchemaNode) => void;
  onViewDiagram: (connection: Connection) => void;
  onViewStructure: (connection: Connection, node?: SchemaNode) => void;
  onViewUsers: (connection: Connection) => void;
  onViewKeys: (connection: Connection) => void;
  onCreateDatabase: (connection: Connection) => void;
  onOpenProjectSettings: (projectId: string) => void;
  onNewConnection: (request: NewConnectionRequest) => void;
  onEditConnection: (connection: Connection, projectId: string | null) => void;
};

export function ConnectionTree({
  store,
  filter,
  selection,
  onActivateConnection,
  onOpenNode,
  onNewQuery,
  onViewDiagram,
  onViewStructure,
  onViewUsers,
  onViewKeys,
  onCreateDatabase,
  onOpenProjectSettings,
  onNewConnection,
  onEditConnection,
}: ConnectionTreeProps): React.JSX.Element {
  const { projects, connections, layout, setProjects, setLayout } = store;
  const [expandedIds, setExpandedIds] = useState(() => new Set(["shop", "shop-dev"]));
  const [restoredIds, setRestoredIds] = useState(store.restoredIds);
  if (store.restoredIds !== restoredIds) {
    setRestoredIds(store.restoredIds);
    const restored = new Set(store.restoredIds);
    const groups = Object.entries(layout)
      .filter(([, ids]) => ids.some((id) => restored.has(id)))
      .map(([groupId]) => groupId);
    setExpandedIds(new Set([...expandedIds, ...restored, ...groups]));
  }
  const [deleting, setDeleting] = useState<Project | null>(null);
  const [deletingConnection, setDeletingConnection] = useState<Connection | null>(null);
  const snapshot = useRef({ projects, layout });
  const dragLayout = useRef(layout);
  const filtering = filter.trim() !== "";
  const visible = useMemo(
    () => filterConnections(layout, projects, connections, filter),
    [layout, projects, connections, filter],
  );

  function toggle(id: string): void {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
  }

  function renderConnections(groupId: string): React.ReactNode {
    return (visible[groupId] ?? []).map((id, index) => {
      const connection = connections.get(id);
      return (
        connection && (
          <ConnectionItem
            key={id}
            connection={connection}
            index={index}
            groupId={groupId}
            projects={projects}
            selectedNodeId={selection?.connectionId === id ? selection.nodeId : null}
            expanded={expandedIds.has(id)}
            sortable={!filtering}
            filter={filter}
            onToggle={() => {
              const opening = !expandedIds.has(id);
              toggle(id);
              onActivateConnection(connection);
              if (
                opening &&
                (connection.status === "disconnected" || connection.status === "failed")
              ) {
                void store.connect(id);
              }
            }}
            onConnect={() => {
              setExpandedIds((current) => new Set(current).add(id));
              void store.connect(id);
            }}
            onDisconnect={() => {
              if (expandedIds.has(id)) {
                toggle(id);
              }
              store.disconnect(id);
            }}
            onRefresh={() => {
              void store.refresh(id);
            }}
            onMove={(target) => {
              store.moveConnection(id, target);
            }}
            onOpenNode={(node) => {
              onOpenNode(connection, node);
            }}
            onNewQuery={(node) => {
              onNewQuery(connection, node);
            }}
            onViewDiagram={() => {
              onViewDiagram(connection);
            }}
            onViewStructure={(node) => {
              onViewStructure(connection, node);
            }}
            onViewUsers={() => {
              onViewUsers(connection);
            }}
            onViewKeys={() => {
              onViewKeys(connection);
            }}
            onCreateDatabase={() => {
              onCreateDatabase(connection);
            }}
            onEdit={() => {
              onEditConnection(connection, groupId === UNGROUPED ? null : groupId);
            }}
            onDuplicate={() => {
              store.duplicateConnection(id).catch((error: unknown) => {
                toast.add({
                  title: "Could not duplicate the connection",
                  description: errorMessage(error),
                  type: "error",
                });
              });
            }}
            onDelete={() => {
              setDeletingConnection(connection);
            }}
          />
        )
      );
    });
  }

  return (
    <DragDropProvider
      sensors={sensors}
      onDragStart={() => {
        snapshot.current = { projects, layout };
        dragLayout.current = layout;
      }}
      onDragOver={(event) => {
        if (event.operation.source?.type === "connection") {
          dragLayout.current = move(dragLayout.current, event);
          setLayout(dragLayout.current);
        }
      }}
      onDragEnd={(event) => {
        if (event.canceled) {
          setProjects(snapshot.current.projects);
          setLayout(snapshot.current.layout);
        } else if (event.operation.source?.type === "project") {
          store.reorderProjects(move(projects, event));
        } else if (dragLayout.current !== snapshot.current.layout) {
          store.saveLayout(dragLayout.current);
        }
      }}
    >
      <ul aria-label="Projects" className="flex flex-col gap-2.5">
        {projects.map((project, index) => {
          const ids = visible[project.id];
          if (filtering && !ids) {
            return null;
          }
          return (
            <ProjectGroup
              key={project.id}
              project={project}
              index={index}
              count={ids?.length ?? 0}
              expanded={filtering || expandedIds.has(project.id)}
              sortable={!filtering}
              onToggle={() => {
                toggle(project.id);
              }}
              onNewConnection={() => {
                onNewConnection({ projectId: project.id });
              }}
              onOpenSettings={() => {
                onOpenProjectSettings(project.id);
              }}
              onCollapseOthers={() => {
                setExpandedIds((current) => {
                  const others = new Set(projects.map((entry) => entry.id));
                  others.delete(project.id);
                  return new Set([...current, project.id].filter((id) => !others.has(id)));
                });
              }}
              onDelete={() => {
                setDeleting(project);
              }}
            >
              {renderConnections(project.id)}
            </ProjectGroup>
          );
        })}
      </ul>
      <UngroupedConnections empty={(visible[UNGROUPED] ?? []).length === 0}>
        {renderConnections(UNGROUPED)}
      </UngroupedConnections>
      <DeleteProjectDialog
        project={deleting}
        connectionCount={deleting ? (layout[deleting.id] ?? []).length : 0}
        onCancel={() => {
          setDeleting(null);
        }}
        onConfirm={(project, withConnections) => {
          store.deleteProject(project.id, withConnections);
          setDeleting(null);
        }}
      />
      <ConfirmDeleteDialog
        open={deletingConnection !== null}
        title="Delete Connection"
        description="This connection will be deleted, along with the passwords saved for it in the keychain."
        confirmText={deletingConnection ? connectionName(deletingConnection) : ""}
        actionLabel="Delete Connection"
        onOpenChange={(open) => {
          if (!open) {
            setDeletingConnection(null);
          }
        }}
        onConfirm={() => {
          if (deletingConnection) {
            store.deleteConnection(deletingConnection.id);
          }
          setDeletingConnection(null);
        }}
      />
    </DragDropProvider>
  );
}
