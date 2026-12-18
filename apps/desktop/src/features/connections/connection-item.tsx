import { useSortable } from "@dnd-kit/react/sortable";
import {
  ChevronRightIcon,
  CopyIcon,
  FileCodeIcon,
  FolderInputIcon,
  FolderMinusIcon,
  PencilIcon,
  PlugIcon,
  RefreshCwIcon,
  Trash2Icon,
  UnplugIcon,
} from "lucide-react";
import { ConnectionSummary } from "@/components/connection-summary.tsx";
import { TreeView } from "@/components/tree-view/tree-view.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { ConnectionState } from "@/features/connections/connection-state.tsx";
import { ProjectIcon } from "@/features/connections/project-icon.tsx";
import { SchemaNodeMenu } from "@/features/connections/schema-node-menu.tsx";
import {
  type Connection,
  connectionName,
  type Project,
  type SchemaNode,
  statusDot,
  UNGROUPED,
} from "@/features/connections/types.ts";
import { copyText } from "@/lib/copy-text.ts";
import { cn } from "@/lib/utils.ts";

export type ConnectionItemProps = {
  connection: Connection;
  index: number;
  groupId: string;
  projects: Project[];
  selectedNodeId: string | null;
  expanded: boolean;
  sortable: boolean;
  onToggle: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefresh: () => void;
  onMove: (groupId: string) => void;
  onOpenNode: (node: SchemaNode) => void;
  onNewQuery: (node?: SchemaNode) => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function ConnectionItem({
  connection,
  index,
  groupId,
  projects,
  selectedNodeId,
  expanded,
  sortable,
  onToggle,
  onConnect,
  onDisconnect,
  onRefresh,
  onMove,
  onOpenNode,
  onNewQuery,
  onEdit,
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
  const name = connectionName(connection);
  const { status, schema } = connection;
  const otherProjects = projects.filter((project) => project.id !== groupId);

  function openTable(node: SchemaNode): void {
    if (node.kind === "table" || node.kind === "view") {
      onOpenNode(node);
    }
  }

  return (
    <li ref={ref} className={cn("flex flex-col", isDragging && "opacity-40")}>
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <button
              ref={handleRef}
              type="button"
              aria-expanded={expanded}
              onClick={onToggle}
              className="flex w-full items-center gap-2 rounded-md py-1.5 pr-2 pl-1 text-left outline-none select-none hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-sidebar-ring/50"
            />
          }
        >
          {status === "connecting" ? (
            <Spinner aria-label="Connecting" className="size-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRightIcon
              aria-hidden
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground transition-transform",
                expanded && "rotate-90",
              )}
            />
          )}
          <ConnectionSummary
            engine={connection.engine}
            name={name}
            host={connection.host}
            environment={connection.environment}
            status={statusDot(status)}
          />
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-48">
          <ContextMenuGroup>
            <ContextMenuItem
              onClick={() => {
                onNewQuery();
              }}
            >
              <FileCodeIcon />
              New Query
            </ContextMenuItem>
            {status === "connected" ? (
              <>
                <ContextMenuItem onClick={onRefresh}>
                  <RefreshCwIcon />
                  Refresh
                </ContextMenuItem>
                <ContextMenuItem onClick={onDisconnect}>
                  <UnplugIcon />
                  Disconnect
                </ContextMenuItem>
              </>
            ) : (
              <ContextMenuItem disabled={status === "connecting"} onClick={onConnect}>
                <PlugIcon />
                Connect
              </ContextMenuItem>
            )}
          </ContextMenuGroup>
          <ContextMenuSeparator />
          <ContextMenuGroup>
            <ContextMenuItem onClick={onEdit}>
              <PencilIcon />
              Edit Connection
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => {
                void copyText(connection.host);
              }}
            >
              <CopyIcon />
              Copy Host
            </ContextMenuItem>
          </ContextMenuGroup>
          {(otherProjects.length > 0 || groupId !== UNGROUPED) && (
            <>
              <ContextMenuSeparator />
              <ContextMenuGroup>
                {otherProjects.length > 0 && (
                  <ContextMenuSub>
                    <ContextMenuSubTrigger className="gap-2">
                      <FolderInputIcon />
                      Move to Project
                    </ContextMenuSubTrigger>
                    <ContextMenuSubContent className="min-w-40">
                      <ContextMenuGroup>
                        {otherProjects.map((project) => (
                          <ContextMenuItem
                            key={project.id}
                            onClick={() => {
                              onMove(project.id);
                            }}
                          >
                            <ProjectIcon project={project} />
                            <span className="truncate">{project.name}</span>
                          </ContextMenuItem>
                        ))}
                      </ContextMenuGroup>
                    </ContextMenuSubContent>
                  </ContextMenuSub>
                )}
                {groupId !== UNGROUPED && (
                  <ContextMenuItem
                    onClick={() => {
                      onMove(UNGROUPED);
                    }}
                  >
                    <FolderMinusIcon />
                    Remove from Project
                  </ContextMenuItem>
                )}
              </ContextMenuGroup>
            </>
          )}
          <ContextMenuSeparator />
          <ContextMenuGroup>
            <ContextMenuItem variant="destructive" onClick={onDelete}>
              <Trash2Icon />
              Delete Connection
            </ContextMenuItem>
          </ContextMenuGroup>
        </ContextMenuContent>
      </ContextMenu>
      {expanded && schema.length === 0 && (
        <ConnectionState status={status} error={connection.error} onConnect={onConnect} />
      )}
      {expanded && schema.length > 0 && (
        <TreeView
          nodes={schema}
          label={`${name} schema`}
          selectedId={selectedNodeId}
          defaultExpandedIds={schema.length === 1 ? schema.map((node) => node.id) : []}
          expandOnClick={(node) => node.kind !== "table" && node.kind !== "view"}
          onSelect={openTable}
          onActivate={openTable}
          contextMenu={(node) => (
            <SchemaNodeMenu
              node={node}
              onOpen={onOpenNode}
              onNewQuery={onNewQuery}
              onRefresh={onRefresh}
            />
          )}
          className="py-0.5 pl-4"
        />
      )}
    </li>
  );
}
