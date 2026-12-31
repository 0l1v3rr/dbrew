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

  it("opens the same menu from the three dots without selecting the node", async () => {
    const onSelect = vi.fn();
    render(
      <TreeView
        nodes={nodes}
        label="Schema"
        onSelect={onSelect}
        contextMenu={(node) => <ContextMenuItem>Copy {node.label}</ContextMenuItem>}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "More Actions" }));

    expect(await screen.findByRole("menuitem", { name: "Copy public" })).toBeInTheDocument();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("neither selects nor expands the right-clicked node", () => {
    const onSelect = vi.fn();
    render(<TreeView nodes={nodes} label="Schema" onSelect={onSelect} />);
    const item = screen.getByRole("treeitem", { name: "public" });

    fireEvent.contextMenu(item);

    expect(onSelect).not.toHaveBeenCalled();
    expect(item).toHaveAttribute("aria-expanded", "false");
  });

  it("expands a node on one click", () => {
    render(<TreeView nodes={nodes} label="Schema" />);

    fireEvent.click(screen.getByRole("treeitem", { name: "public" }));

    expect(screen.getByRole("treeitem", { name: "orders" })).toBeInTheDocument();
  });

  it("keeps a node closed on click when it does not expand on click", () => {
    render(<TreeView nodes={nodes} label="Schema" expandOnClick={() => false} />);

    fireEvent.click(screen.getByRole("treeitem", { name: "public" }));

    expect(screen.queryByRole("treeitem", { name: "orders" })).not.toBeInTheDocument();
  });

  it("selects a node on click", () => {
    const onSelect = vi.fn();
    render(<TreeView nodes={nodes} label="Schema" onSelect={onSelect} />);

    fireEvent.click(screen.getByRole("treeitem", { name: "public" }));

    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "public" }));
  });

  it("draws only the part of a long list that can be seen", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    const keys = Array.from({ length: 10_000 }, (_, index) => ({
      id: String(index),
      label: `key ${String(index)}`,
    }));

    render(
      <div data-slot="scroll-area-viewport">
        <TreeView nodes={keys} label="Keys" />
      </div>,
    );

    expect(screen.getAllByRole("treeitem").length).toBeLessThan(100);
    expect(screen.getByRole("treeitem", { name: "key 0" })).toBeInTheDocument();
  });
});
