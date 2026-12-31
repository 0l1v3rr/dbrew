import type { SchemaNode_Serialize, SchemaNodeKind_Serialize } from "@/bindings.gen.ts";
import { dataIcons, keyIcons, schemaIcons } from "@/features/connections/schema-icons.ts";
import type { SchemaNode, SchemaNodeKind } from "@/features/connections/types.ts";

const kinds: Record<SchemaNodeKind_Serialize["type"], SchemaNodeKind> = {
  schema: "schema",
  folder: "folder",
  table: "table",
  view: "view",
  function: "function",
  keys: "keys",
  column: "column",
};

function icon(kind: SchemaNodeKind_Serialize): SchemaNode["icon"] {
  if (kind.type !== "column") {
    return schemaIcons[kind.type];
  }
  return kind.key ? keyIcons[kind.key] : dataIcons[kind.data];
}

export function toSchemaNodes(nodes: SchemaNode_Serialize[]): SchemaNode[] {
  return nodes.map((node) => ({
    id: node.id,
    label: node.label,
    kind: kinds[node.kind.type],
    key: node.kind.type === "column" ? (node.kind.key ?? undefined) : undefined,
    data: node.kind.type === "column" ? node.kind.data : undefined,
    detail: node.detail ?? undefined,
    icon: icon(node.kind),
    children: node.children.length > 0 ? toSchemaNodes(node.children) : undefined,
  }));
}
