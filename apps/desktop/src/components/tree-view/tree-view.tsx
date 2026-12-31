import { useMemo, useRef, useState } from "react";
import {
  flattenTree,
  type TreeNode,
  type TreeNodeOf,
} from "@/components/tree-view/flatten-tree.ts";
import { TreeViewItem } from "@/components/tree-view/tree-view-item.tsx";
import { useVisibleRows } from "@/components/tree-view/use-visible-rows.ts";
import { cn } from "@/lib/utils.ts";

export type TreeViewProps<T extends TreeNodeOf<T> = TreeNode> = {
  nodes: T[];
  label: string;
  selectedId?: string | null;
  onSelect?: (node: T) => void;
  onActivate?: (node: T) => void;
  defaultExpandedIds?: string[];
  expandOnClick?: (node: T) => boolean;
  filter?: string;
  contextMenu?: (node: T) => React.ReactNode;
  className?: string;
};

function expandsOnClick(): boolean {
  return true;
}

export function TreeView<T extends TreeNodeOf<T> = TreeNode>({
  nodes,
  label,
  selectedId = null,
  onSelect,
  onActivate,
  defaultExpandedIds = [],
  expandOnClick = expandsOnClick,
  filter = "",
  contextMenu,
  className,
}: TreeViewProps<T>): React.JSX.Element {
  const [expandedIds, setExpandedIds] = useState(() => new Set(defaultExpandedIds));
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const itemRefs = useRef(new Map<string, HTMLLIElement>());
  const focusWhenDrawn = useRef<string | null>(null);
  const visible = useMemo(
    () => flattenTree(nodes, expandedIds, filter),
    [nodes, expandedIds, filter],
  );
  const activeId =
    visible.find(({ node }) => node.id === focusedId)?.node.id ??
    visible.find(({ node }) => node.id === selectedId)?.node.id ??
    visible[0]?.node.id;
  const drawn = useVisibleRows(list, visible.length);
  const rows = visible.slice(drawn.start, drawn.end);
  const tabStop = rows.some(({ node }) => node.id === activeId) ? activeId : rows[0]?.node.id;

  function setExpanded(id: string, expanded: boolean): void {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (expanded) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }

  function focus(id: string | undefined): void {
    if (id === undefined) {
      return;
    }
    setFocusedId(id);
    const item = itemRefs.current.get(id);
    if (item) {
      item.focus();
    } else {
      focusWhenDrawn.current = id;
      drawn.scrollToRow(visible.findIndex(({ node }) => node.id === id));
    }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLElement>): void {
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) {
      return;
    }
    const index = visible.findIndex(({ node }) => node.id === activeId);
    const current = visible[index];
    if (!current) {
      return;
    }
    const hasChildren = (current.node.children ?? []).length > 0;

    switch (event.key) {
      case "ArrowDown":
        focus(visible[index + 1]?.node.id);
        break;
      case "ArrowUp":
        focus(visible[index - 1]?.node.id);
        break;
      case "Home":
        focus(visible[0]?.node.id);
        break;
      case "End":
        focus(visible.at(-1)?.node.id);
        break;
      case "ArrowRight":
        if (hasChildren && !current.expanded) {
          setExpanded(current.node.id, true);
        } else if (current.expanded) {
          focus(visible[index + 1]?.node.id);
        }
        break;
      case "ArrowLeft":
        if (current.expanded) {
          setExpanded(current.node.id, false);
        } else {
          focus(current.parentId ?? undefined);
        }
        break;
      case "Enter":
        onActivate?.(current.node);
        break;
      case " ":
        onSelect?.(current.node);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return (
    <ul
      ref={list}
      role="tree"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn("flex flex-col gap-px", className)}
      style={drawn.style}
    >
      {rows.map((item) => (
        <TreeViewItem
          key={item.node.id}
          item={item}
          selected={item.node.id === selectedId}
          focused={item.node.id === tabStop}
          contextMenu={contextMenu?.(item.node)}
          itemRef={(element) => {
            if (element) {
              itemRefs.current.set(item.node.id, element);
              if (focusWhenDrawn.current === item.node.id) {
                focusWhenDrawn.current = null;
                element.focus();
              }
            } else {
              itemRefs.current.delete(item.node.id);
            }
          }}
          onClick={() => {
            setFocusedId(item.node.id);
            onSelect?.(item.node);
            if (expandOnClick(item.node)) {
              setExpanded(item.node.id, !item.expanded);
            }
          }}
          onContextMenu={() => {
            setFocusedId(item.node.id);
          }}
          onDoubleClick={() => {
            if ((item.node.children ?? []).length === 0) {
              onActivate?.(item.node);
            } else if (!expandOnClick(item.node)) {
              setExpanded(item.node.id, !item.expanded);
            }
          }}
          onToggle={() => {
            setExpanded(item.node.id, !item.expanded);
          }}
        />
      ))}
    </ul>
  );
}
