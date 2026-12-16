export type TreeNode = {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  detail?: string;
  children?: TreeNode[];
};

export type TreeNodeOf<T> = Omit<TreeNode, "children"> & { children?: T[] };

export type VisibleTreeNode<T extends TreeNodeOf<T> = TreeNode> = {
  node: T;
  level: number;
  parentId: string | null;
  expanded: boolean;
};

function matches<T extends TreeNodeOf<T>>(node: T, query: string): boolean {
  return (
    node.label.toLowerCase().includes(query) ||
    (node.children ?? []).some((child) => matches(child, query))
  );
}

export function flattenTree<T extends TreeNodeOf<T>>(
  nodes: T[],
  expandedIds: ReadonlySet<string>,
  filter = "",
): VisibleTreeNode<T>[] {
  const query = filter.trim().toLowerCase();
  const result: VisibleTreeNode<T>[] = [];

  function visit(list: T[], level: number, parentId: string | null): void {
    for (const node of list) {
      if (query && !matches(node, query)) {
        continue;
      }
      const hasChildren = node.children !== undefined && node.children.length > 0;
      const expanded = hasChildren && (query !== "" || expandedIds.has(node.id));
      result.push({ node, level, parentId, expanded });
      if (expanded && node.children) {
        visit(node.children, level + 1, node.id);
      }
    }
  }

  visit(nodes, 1, null);
  return result;
}
