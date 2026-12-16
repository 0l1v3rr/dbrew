import { ChevronRightIcon } from "lucide-react";
import type { VisibleTreeNode } from "@/components/tree-view/flatten-tree.ts";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { cn } from "@/lib/utils.ts";

export type TreeViewItemProps = {
  item: VisibleTreeNode;
  selected: boolean;
  focused: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
  onToggle: () => void;
  itemRef: (element: HTMLLIElement | null) => void;
  contextMenu?: React.ReactNode;
};

export function TreeViewItem({
  item,
  selected,
  focused,
  onClick,
  onDoubleClick,
  onToggle,
  itemRef,
  contextMenu,
}: TreeViewItemProps): React.JSX.Element {
  const { node, level, expanded } = item;
  const hasChildren = node.children !== undefined && node.children.length > 0;
  const Icon = node.icon;

  const row = (
    <li
      ref={itemRef}
      role="treeitem"
      aria-level={level}
      aria-expanded={hasChildren ? expanded : undefined}
      aria-selected={selected}
      tabIndex={focused ? 0 : -1}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onClick}
      style={{ paddingLeft: `${String((level - 1) * 14 + 4)}px` }}
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-md pr-2 text-sm outline-none select-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/50",
        selected && "bg-accent text-accent-foreground hover:bg-accent",
      )}
    >
      <span
        aria-hidden
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        className={cn(
          "flex size-4 shrink-0 items-center justify-center text-muted-foreground",
          !hasChildren && "invisible",
        )}
      >
        <ChevronRightIcon
          className={cn("size-3.5 transition-transform", expanded && "rotate-90")}
        />
      </span>
      {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
      <span className="truncate">{node.label}</span>
      {node.detail && (
        <span className="ml-auto shrink-0 pl-2 font-mono text-xs text-muted-foreground">
          {node.detail}
        </span>
      )}
    </li>
  );

  if (!contextMenu) {
    return row;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger render={row} />
      <ContextMenuContent className="min-w-48">{contextMenu}</ContextMenuContent>
    </ContextMenu>
  );
}
