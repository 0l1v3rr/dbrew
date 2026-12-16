import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";
import { TreeView } from "@/components/tree-view/tree-view.tsx";
import { ContextMenuItem } from "@/components/ui/context-menu.tsx";

const nodes: TreeNode[] = [
  {
    id: "public",
    label: "public",
    children: [
      { id: "orders", label: "orders" },
      { id: "customers", label: "customers" },
    ],
  },
];

describe("TreeView", () => {
  it("expands a node with the right arrow key", () => {
    render(<TreeView nodes={nodes} label="Schema" />);

    fireEvent.keyDown(screen.getByRole("treeitem", { name: "public" }), { key: "ArrowRight" });

    expect(screen.getByRole("treeitem", { name: "orders" })).toBeInTheDocument();
  });

  it("activates a leaf with Enter", () => {
    const onActivate = vi.fn();
    render(
      <TreeView
        nodes={nodes}
        label="Schema"
        defaultExpandedIds={["public"]}
        onActivate={onActivate}
      />,
    );
    const tree = screen.getByRole("tree");

    fireEvent.keyDown(tree, { key: "ArrowDown" });
    fireEvent.keyDown(tree, { key: "Enter" });

    expect(onActivate).toHaveBeenCalledWith(expect.objectContaining({ id: "orders" }));
  });

  it("opens the context menu of the right-clicked node", async () => {
    render(
      <TreeView
        nodes={nodes}
        label="Schema"
        contextMenu={(node) => <ContextMenuItem>Copy {node.label}</ContextMenuItem>}
      />,
    );

    fireEvent.contextMenu(screen.getByRole("treeitem", { name: "public" }));

    expect(await screen.findByRole("menuitem", { name: "Copy public" })).toBeInTheDocument();
  });

  it("selects a node on click", () => {
    const onSelect = vi.fn();
    render(<TreeView nodes={nodes} label="Schema" onSelect={onSelect} />);

    fireEvent.click(screen.getByRole("treeitem", { name: "public" }));

    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "public" }));
  });
});
