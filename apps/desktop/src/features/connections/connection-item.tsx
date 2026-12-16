import { useSortable } from "@dnd-kit/react/sortable";
import {
  ChevronRightIcon,
  CopyIcon,
  FolderInputIcon,
  FolderMinusIcon,
  PencilIcon,
  Trash2Icon,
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
import { ProjectIcon } from "@/features/connections/project-icon.tsx";
import { SchemaNodeMenu } from "@/features/connections/schema-node-menu.tsx";
import {
  type Connection,
  connectionName,
  type Project,
  type SchemaNode,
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
  onMove: (groupId: string) => void;
  onOpenNode: (node: SchemaNode) => void;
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
  onMove,
  onOpenNode,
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
  const otherProjects = projects.filter((project) => project.id !== groupId);

  function openTable(node: SchemaNode): void {
    if (node.kind === "table") {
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
          <ChevronRightIcon
            aria-hidden
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform",
              expanded && "rotate-90",
            )}
          />
          <ConnectionSummary
            engine={connection.engine}
            name={name}
            host={connection.host}
            environment={connection.environment}
          />
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-48">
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
      {expanded && connection.schema.length === 0 && (
        <p className="py-1 pl-9 text-xs text-muted-foreground">Not connected</p>
      )}
      {expanded && connection.schema.length > 0 && (
        <TreeView
          nodes={connection.schema}
          label={`${name} schema`}
          selectedId={selectedNodeId}
          onSelect={openTable}
          onActivate={openTable}
          contextMenu={(node) => <SchemaNodeMenu node={node} onOpen={onOpenNode} />}
          className="py-0.5 pl-4"
        />
      )}
    </li>
  );
}
