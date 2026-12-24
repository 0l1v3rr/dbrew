import { TableIcon } from "lucide-react";
import { describe, expect, it } from "vitest";
import type { SchemaNode_Serialize } from "@/bindings.gen.ts";
import { PrimaryKeyIcon } from "@/components/primary-key-icon.tsx";
import { toSchemaNodes } from "@/features/connections/to-schema-nodes.ts";

function node(
  id: string,
  kind: SchemaNode_Serialize["kind"],
  children: SchemaNode_Serialize[] = [],
): SchemaNode_Serialize {
  return { id, label: id, kind, detail: null, children };
}

describe("toSchemaNodes", () => {
  it("keeps a schema apart from a folder and keeps the tree", () => {
    const nodes = toSchemaNodes([
      node("public", { type: "schema" }, [node("public.orders", { type: "table" })]),
    ]);

    expect(nodes).toMatchObject([
      { kind: "schema", children: [{ id: "public.orders", kind: "table", icon: TableIcon }] },
    ]);
  });

  it("gives a key column the key icon and its type as detail", () => {
    const [column] = toSchemaNodes([
      { ...node("id", { type: "column", data: "number", key: "primary" }), detail: "bigint" },
    ]);

    expect(column).toMatchObject({
      kind: "column",
      key: "primary",
      icon: PrimaryKeyIcon,
      detail: "bigint",
    });
  });

  it("leaves a node without children as a leaf", () => {
    const [table] = toSchemaNodes([node("empty_table", { type: "table" })]);

    expect(table?.children).toBeUndefined();
  });
});
