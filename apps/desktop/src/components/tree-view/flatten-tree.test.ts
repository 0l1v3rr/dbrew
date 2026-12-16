import { describe, expect, it } from "vitest";
import { flattenTree, type TreeNode } from "@/components/tree-view/flatten-tree.ts";

const tree: TreeNode[] = [
  {
    id: "public",
    label: "public",
    children: [
      { id: "orders", label: "orders", children: [{ id: "orders.id", label: "id" }] },
      {
        id: "customers",
        label: "customers",
        children: [{ id: "customers.email", label: "email" }],
      },
    ],
  },
  { id: "audit", label: "audit", children: [] },
];

function labels(expanded: string[], filter?: string): string[] {
  return flattenTree(tree, new Set(expanded), filter).map(
    ({ node, level }) => `${String(level)}:${node.label}`,
  );
}

describe("flattenTree", () => {
  it("shows only the top level when nothing is expanded", () => {
    expect(labels([])).toEqual(["1:public", "1:audit"]);
  });

  it("shows the children of expanded nodes one level deeper", () => {
    expect(labels(["public", "orders"])).toEqual([
      "1:public",
      "2:orders",
      "3:id",
      "2:customers",
      "1:audit",
    ]);
  });

  it("keeps matching nodes and their ancestors expanded while filtering", () => {
    expect(labels([], "EMAIL")).toEqual(["1:public", "2:customers", "3:email"]);
  });

  it("records the parent of every visible node", () => {
    const visible = flattenTree(tree, new Set(["public"]));

    expect(visible.find(({ node }) => node.id === "orders")?.parentId).toBe("public");
  });
});
