import { CollisionPriority } from "@dnd-kit/abstract";
import { useDragOperation, useDroppable } from "@dnd-kit/react";
import { UNGROUPED } from "@/features/connections/types.ts";
import { cn } from "@/lib/utils.ts";

export type UngroupedConnectionsProps = {
  empty: boolean;
  children: React.ReactNode;
};

export function UngroupedConnections({
  empty,
  children,
}: UngroupedConnectionsProps): React.JSX.Element {
  const { ref, isDropTarget } = useDroppable({
    id: UNGROUPED,
    type: "group",
    accept: "connection",
    collisionPriority: CollisionPriority.Low,
  });
  const { source } = useDragOperation();
  const draggingConnection = source?.type === "connection";

  return (
    <ul
      ref={ref}
      aria-label="Connections without a project"
      className={cn(
        "flex min-h-2 flex-col gap-px rounded-lg",
        isDropTarget && empty && "bg-sidebar-accent/60",
      )}
    >
      {children}
      {empty && draggingConnection && (
        <li className="rounded-md border border-dashed px-2 py-2 text-center text-[11px] text-muted-foreground">
          Drop here to remove from the project
        </li>
      )}
    </ul>
  );
}
