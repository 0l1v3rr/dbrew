import { CollisionPriority } from "@dnd-kit/abstract";
import { useSortable } from "@dnd-kit/react/sortable";
import { ChevronRightIcon, SettingsIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { ProjectIcon } from "@/features/connections/project-icon.tsx";
import type { Project } from "@/features/connections/types.ts";
import { cn } from "@/lib/utils.ts";

export type ProjectGroupProps = {
  project: Project;
  index: number;
  count: number;
  expanded: boolean;
  sortable: boolean;
  onToggle: () => void;
  onOpenSettings: () => void;
  onDelete: () => void;
  children: React.ReactNode;
};

export function ProjectGroup({
  project,
  index,
  count,
  expanded,
  sortable,
  onToggle,
  onOpenSettings,
  onDelete,
  children,
}: ProjectGroupProps): React.JSX.Element {
  const { ref, handleRef, isDragging, isDropTarget } = useSortable({
    id: project.id,
    index,
    group: "projects",
    type: "project",
    accept: ["project", "connection"],
    collisionPriority: CollisionPriority.Low,
    disabled: !sortable,
  });

  return (
    <li
      ref={ref}
      className={cn(
        "flex flex-col rounded-lg",
        isDragging && "opacity-40",
        isDropTarget && !expanded && "bg-sidebar-accent/60 ring-1 ring-primary/40",
      )}
    >
      <ContextMenu>
        <ContextMenuTrigger
          render={
            <div
              ref={handleRef}
              className="group/project flex h-8 items-center gap-1 select-none"
            />
          }
        >
          <button
            type="button"
            aria-expanded={expanded}
            onClick={onToggle}
            className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-md pr-1 pl-1 text-left text-sm outline-none hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-sidebar-ring/50"
          >
            <ChevronRightIcon
              aria-hidden
              className={cn(
                "size-3.5 shrink-0 text-muted-foreground transition-transform",
                expanded && "rotate-90",
              )}
            />
            <ProjectIcon project={project} />
            <span className="truncate font-medium">{project.name}</span>
            <span className="ml-auto text-xs text-muted-foreground tabular-nums">{count}</span>
          </button>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Project Settings"
                  className="opacity-0 group-hover/project:opacity-100 focus-visible:opacity-100"
                  onClick={onOpenSettings}
                />
              }
            >
              <SettingsIcon />
            </TooltipTrigger>
            <TooltipContent>Project Settings</TooltipContent>
          </Tooltip>
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-48">
          <ContextMenuGroup>
            <ContextMenuItem onClick={onOpenSettings}>
              <SettingsIcon />
              Project Settings
            </ContextMenuItem>
          </ContextMenuGroup>
          <ContextMenuSeparator />
          <ContextMenuGroup>
            <ContextMenuItem variant="destructive" onClick={onDelete}>
              <Trash2Icon />
              Delete Project
            </ContextMenuItem>
          </ContextMenuGroup>
        </ContextMenuContent>
      </ContextMenu>
      {expanded && (
        <ul className="ml-3 flex flex-col gap-px border-l border-sidebar-border pl-1.5">
          {children}
          {count === 0 && (
            <li className="px-2 py-1.5 text-xs text-muted-foreground">Drag connections here</li>
          )}
        </ul>
      )}
    </li>
  );
}
