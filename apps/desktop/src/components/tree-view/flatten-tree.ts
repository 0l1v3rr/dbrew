export type TreeNode = {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  detail?: string;
  children?: TreeNode[];
};

export type VisibleTreeNode = {
  node: TreeNode;
  level: number;
  parentId: string | null;
  expanded: boolean;
};

function matches(node: TreeNode, query: string): boolean {
  return (
    node.label.toLowerCase().includes(query) ||
    (node.children ?? []).some((child) => matches(child, query))
  );
}

export function flattenTree(
  nodes: TreeNode[],
  expandedIds: ReadonlySet<string>,
  filter = "",
): VisibleTreeNode[] {
  const query = filter.trim().toLowerCase();
  const result: VisibleTreeNode[] = [];

  function visit(list: TreeNode[], level: number, parentId: string | null): void {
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
