import { useSortable } from "@dnd-kit/react/sortable";
import {
  ChevronRightIcon,
  CopyIcon,
  FolderInputIcon,
  FolderMinusIcon,
  TableIcon,
} from "lucide-react";
import { useState } from "react";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";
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
import { SchemaNodeMenu } from "@/features/gallery/blocks/schema-node-menu.tsx";
import {
  type Connection,
  connectionName,
  type Project,
  UNGROUPED,
} from "@/features/connections/types.ts";
import { cn } from "@/lib/utils.ts";

export type ConnectionItemProps = {
  connection: Connection;
  index: number;
  groupId: string;
  projects: Project[];
  active: boolean;
  expanded: boolean;
  sortable: boolean;
  onToggle: () => void;
  onMove: (groupId: string) => void;
  onOpenNode: (node: TreeNode) => void;
};

export function ConnectionItem({
  connection,
  index,
  groupId,
  projects,
  active,
  expanded,
  sortable,
  onToggle,
  onMove,
  onOpenNode,
}: ConnectionItemProps): React.JSX.Element {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const { ref, handleRef, isDragging } = useSortable({
    id: connection.id,
    index,
    group: groupId,
    type: "connection",
    accept: "connection",
    disabled: !sortable,
  });
  const name = connectionName(connection);

  return (
    <li ref={ref} className={cn("flex flex-col", isDragging && "opacity-40")}>
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <button
              ref={handleRef}
              type="button"
              aria-expanded={expanded}
              data-active={active || undefined}
              onClick={onToggle}
              className="flex w-full items-center gap-2 rounded-md py-1.5 pr-2 pl-1 text-left outline-none select-none hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-sidebar-ring/50 data-active:bg-sidebar-accent"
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
          <EngineIcon engine={connection.engine} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-medium">{name}</span>
              {connection.environment && (
                <EnvironmentBadge
                  kind={connection.environment.kind}
                  label={connection.environment.label}
                  className="ml-auto h-4.5 shrink-0 px-1.5 text-[11px]"
                />
              )}
            </span>
            <span className="truncate font-mono text-[11px] text-muted-foreground">
              {connection.host}
            </span>
          </span>
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-48">
          <ContextMenuGroup>
            <ContextMenuSub>
              <ContextMenuSubTrigger>
                <FolderInputIcon />
                Move to Project
              </ContextMenuSubTrigger>
              <ContextMenuSubContent>
                <ContextMenuGroup>
                  {projects.map((project) => (
                    <ContextMenuItem
                      key={project.id}
                      disabled={project.id === groupId}
                      onClick={() => {
                        onMove(project.id);
                      }}
                    >
                      <ProjectIcon project={project} />
                      {project.name}
                    </ContextMenuItem>
                  ))}
                </ContextMenuGroup>
              </ContextMenuSubContent>
            </ContextMenuSub>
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
          <ContextMenuSeparator />
          <ContextMenuGroup>
            <ContextMenuItem
              onClick={() => {
                void navigator.clipboard.writeText(connection.host);
              }}
            >
              <CopyIcon />
              Copy Host
            </ContextMenuItem>
          </ContextMenuGroup>
        </ContextMenuContent>
      </ContextMenu>
      {expanded && (
        <TreeView
          nodes={connection.schema}
          label={`${name} schema`}
          selectedId={selectedNodeId}
          onSelect={(node) => {
            setSelectedNodeId(node.id);
            if (node.icon === TableIcon) {
              onOpenNode(node);
            }
          }}
          onActivate={onOpenNode}
          contextMenu={(node) => <SchemaNodeMenu node={node} onOpen={onOpenNode} />}
          className="py-0.5 pl-4"
        />
      )}
    </li>
  );
}
