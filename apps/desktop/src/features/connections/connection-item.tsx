import { useSortable } from "@dnd-kit/react/sortable";
import { ChevronRightIcon } from "lucide-react";
import { ConnectionSummary } from "@/components/connection-summary.tsx";
import { RowActionsMenu } from "@/components/row-actions-menu.tsx";
import { TreeView } from "@/components/tree-view/tree-view.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { ConnectionState } from "@/features/connections/connection-state.tsx";
import { ConnectionMenuItems } from "@/features/connections/connection-menu-items.tsx";
import { filterSchema } from "@/features/connections/filter-connections.ts";
import { SchemaNodeMenu } from "@/features/connections/schema-node-menu.tsx";
import { useEngines } from "@/features/engines/use-engines.ts";
import {
  type Connection,
  connectionName,
  type Project,
  type SchemaNode,
  statusDot,
} from "@/features/connections/types.ts";
import { cn } from "@/lib/utils.ts";

export type ConnectionItemProps = {
  connection: Connection;
  index: number;
  groupId: string;
  projects: Project[];
  selectedNodeId: string | null;
  expanded: boolean;
  sortable: boolean;
  filter: string;
  onToggle: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefresh: () => void;
  onMove: (groupId: string) => void;
  onOpenNode: (node: SchemaNode) => void;
  onNewQuery: (node?: SchemaNode) => void;
  onViewDiagram: () => void;
  onViewStructure: (node?: SchemaNode) => void;
  onViewUsers: () => void;
  onViewKeys: () => void;
  onCreateDatabase: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

function folderIds(nodes: SchemaNode[]): string[] {
  return nodes.flatMap((node) =>
    node.kind === "table" || node.kind === "view"
      ? []
      : [node.id, ...folderIds(node.children ?? [])],
  );
}

export function ConnectionItem({
  connection,
  index,
  groupId,
  projects,
  selectedNodeId,
  expanded,
  sortable,
  filter,
  onToggle,
  onConnect,
  onDisconnect,
  onRefresh,
  onMove,
  onOpenNode,
  onNewQuery,
  onViewDiagram,
  onViewStructure,
  onViewUsers,
  onViewKeys,
  onCreateDatabase,
  onEdit,
  onDuplicate,
  onDelete,
}: ConnectionItemProps): React.JSX.Element {
  const { ref, handleRef, isDragging } = useSortable({
    id: connection.id,
    index,
    group: groupId,
    type: "connection",
    accept: "connection",
    disabled: !sortable,
  });
  const engine = useEngines().find((entry) => entry.id === connection.engine);
  const name = connectionName(connection);
  const { status } = connection;
  const found = filterSchema(connection.schema, filter);
  const searching = found.length > 0;
  const schema = searching ? found : connection.schema;
  const open = expanded || searching;
  const menu = {
    status,
    host: connection.host,
    groupId,
    otherProjects: projects.filter((project) => project.id !== groupId),
    onNewQuery,
    tables:
      engine?.language === "sql"
        ? {
            onViewDiagram,
            onViewStructure: () => {
              onViewStructure();
            },
          }
        : undefined,
    onViewKeys: engine?.language === "sql" ? undefined : onViewKeys,
    onViewUsers: engine?.managesUsers ? onViewUsers : undefined,
    onCreateDatabase: engine?.createsDatabases ? onCreateDatabase : undefined,
    onConnect,
    onDisconnect,
    onRefresh,
    onMove,
    onEdit,
    onDuplicate,
    onDelete,
  };

  function openNode(node: SchemaNode): void {
    if (node.kind === "table" || node.kind === "view") {
      onOpenNode(node);
    } else if (node.kind === "function") {
      onViewStructure(node);
    } else if (node.kind === "keys") {
      onViewKeys();
    }
  }

  return (
    <li ref={ref} className={cn("flex flex-col", isDragging && "opacity-40")}>
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <div className="group/row flex items-center gap-1 rounded-md pr-1 select-none hover:bg-sidebar-accent/60 has-data-popup-open:bg-sidebar-accent/60" />
          }
        >
          <button
            ref={handleRef}
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-md py-1.5 pl-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring/50"
          >
            {status === "connecting" ? (
              <Spinner
                aria-label="Connecting"
                className="size-3.5 shrink-0 text-muted-foreground"
              />
            ) : (
              <ChevronRightIcon
                aria-hidden
                className={cn(
                  "size-3.5 shrink-0 text-muted-foreground transition-transform",
                  open && "rotate-90",
                )}
              />
            )}
            <ConnectionSummary
              engine={connection.engine}
              name={name}
              host={connection.host}
              environment={connection.environment}
              status={statusDot(status)}
              size="sm"
            />
          </button>
          <RowActionsMenu label="Connection Actions">
            <ConnectionMenuItems {...menu} />
          </RowActionsMenu>
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-48">
          <ConnectionMenuItems {...menu} />
        </ContextMenuContent>
      </ContextMenu>
      {open && schema.length === 0 && (
        <ConnectionState status={status} error={connection.error} onConnect={onConnect} />
      )}
      {open && schema.length > 0 && (
        <TreeView
          key={searching ? `search:${filter}` : "schema"}
          nodes={schema}
          label={`${name} schema`}
          selectedId={selectedNodeId}
          defaultExpandedIds={
            searching ? folderIds(schema) : schema.length === 1 ? schema.map((node) => node.id) : []
          }
          expandOnClick={(node) => node.kind !== "table" && node.kind !== "view"}
          onSelect={openNode}
          onActivate={openNode}
          contextMenu={(node) => (
            <SchemaNodeMenu
              node={node}
              onOpen={openNode}
              onNewQuery={onNewQuery}
              onViewStructure={onViewStructure}
              onRefresh={onRefresh}
            />
          )}
          className="py-0.5 pl-4"
        />
      )}
    </li>
  );
}
