import { ChevronRightIcon } from "lucide-react";
import type { VisibleTreeNode } from "@/components/tree-view/flatten-tree.ts";
import { OptionalContextMenu } from "@/components/optional-context-menu.tsx";
import { RowActionsMenu } from "@/components/row-actions-menu.tsx";
import { sidebarMenuText } from "@/lib/sidebar-menu.ts";
import { cn } from "@/lib/utils.ts";

export type TreeViewItemProps = {
  item: VisibleTreeNode;
  selected: boolean;
  focused: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
  onContextMenu: () => void;
  onToggle: () => void;
  itemRef: (element: HTMLLIElement | null) => void;
  contextMenu?: React.ReactNode;
};

function fromRow(event: React.MouseEvent<HTMLElement>): boolean {
  return event.target instanceof Node && event.currentTarget.contains(event.target);
}

export function TreeViewItem({
  item,
  selected,
  focused,
  onClick,
  onDoubleClick,
  onContextMenu,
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
      onClick={(event) => {
        if (fromRow(event)) {
          onClick();
        }
      }}
      onDoubleClick={(event) => {
        if (fromRow(event)) {
          onDoubleClick();
        }
      }}
      onContextMenu={onContextMenu}
      style={{ paddingLeft: `${String((level - 1) * 14 + 4)}px` }}
      className={cn(
        "group/row flex h-7 items-center gap-1.5 rounded-md pr-2 text-[13px] outline-none select-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/50 has-data-popup-open:bg-accent/60 data-popup-open:bg-accent/60",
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
      <span className={cn("min-w-0 truncate", node.detail && "text-xs")}>{node.label}</span>
      {node.detail && (
        <span
          title={node.detail}
          className="ml-auto max-w-1/2 min-w-8 shrink-[100] truncate pl-2 font-mono text-[10px] text-muted-foreground"
        >
          {node.detail}
        </span>
      )}
      {contextMenu && !node.detail && (
        <RowActionsMenu
          label="More Actions"
          className="-mr-1 ml-auto hidden group-hover/row:inline-flex data-popup-open:inline-flex"
        >
          {contextMenu}
        </RowActionsMenu>
      )}
    </li>
  );

  return <OptionalContextMenu trigger={row} menu={contextMenu} className={sidebarMenuText} />;
}
