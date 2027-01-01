import type { SchemaNode } from "@/features/connections/types.ts";

export type FoundTable = {
  node: SchemaNode;
  schema: string;
};

/** Every table and view of a schema tree, with the name of the schema it is in. */
export function tablesOf(nodes: readonly SchemaNode[], schema = ""): FoundTable[] {
  return nodes.flatMap((node) => {
    if (node.kind === "table" || node.kind === "view") {
      return [{ node, schema }];
    }
    return tablesOf(node.children ?? [], node.kind === "schema" ? node.label : schema);
  });
}
