import { describe, expect, it } from "vitest";
import type { SchemaNode_Serialize } from "@/bindings.gen.ts";
import type { DiagramLayout } from "@/features/diagram/diagram-model.ts";
import { isPreviewReadable, mcpDiagramScene } from "@/features/diagram/draw-mcp-diagram.ts";
import type { McpDiagram } from "@/features/mcp/api.ts";

function table(name: string): SchemaNode_Serialize {
  const id = `public.${name}`;
  return {
    id,
    label: name,
    kind: { type: "table" },
    detail: null,
    children: [
      {
        id: `${id}.id`,
        label: "id",
        kind: { type: "column", data: "number", key: "primary" },
        detail: "bigint",
        children: [],
      },
      {
        id: `${id}.note`,
        label: "note",
        kind: { type: "column", data: "text", key: null },
        detail: "text",
        children: [],
      },
    ],
  };
}

const request: McpDiagram = {
  id: 1,
  connectionId: "c1",
  schema: [
    {
      id: "public",
      label: "public",
      kind: { type: "schema" },
      detail: null,
      children: [table("orders"), table("customers"), table("audit_log")],
    },
  ],
  keys: [
    {
      table: "public.orders",
      columns: ["id"],
      references: "public.customers",
      referencedColumns: ["id"],
      unique: false,
      nullable: false,
    },
  ],
  details: [],
  allTables: true,
  keysOnly: null,
};

const layout: DiagramLayout = {
  hiddenTables: ["public.audit_log"],
  keysOnly: true,
  positions: { "public.orders": { x: 900, y: 40 } },
};

describe("mcpDiagramScene", () => {
  it("draws every table and relation when the user has no diagram", () => {
    const scene = mcpDiagramScene(request, null);

    expect(scene.tables.map(({ table: { name, columns } }) => [name, columns.length])).toEqual([
      ["orders", 2],
      ["customers", 2],
      ["audit_log", 2],
    ]);
    expect(scene.edges).toHaveLength(1);
  });

  it("looks like the diagram the user arranged", () => {
    const scene = mcpDiagramScene(request, layout);

    expect(scene.tables.map((entry) => entry.table.name)).toEqual(["orders", "customers"]);
    expect(scene.tables[0]).toMatchObject({ x: 900, y: 40, table: { columns: [{ name: "id" }] } });
  });

  it("leaves the layout of the user out when only some tables are drawn", () => {
    const scene = mcpDiagramScene({ ...request, allTables: false }, layout);

    expect(scene.tables).toHaveLength(3);
    expect(scene.tables[0]).not.toMatchObject({ x: 900, y: 40 });
  });

  it("lets the AI client choose the columns over the diagram of the user", () => {
    const scene = mcpDiagramScene({ ...request, keysOnly: false }, layout);

    expect(scene.tables[0]?.table.columns).toHaveLength(2);
  });
});

describe("isPreviewReadable", () => {
  it("is true for a small diagram and false once the image has to shrink a lot", () => {
    const small = mcpDiagramScene(request, null);
    const spread = mcpDiagramScene(request, {
      hiddenTables: [],
      keysOnly: false,
      positions: { "public.orders": { x: 9000, y: 0 } },
    });

    expect([isPreviewReadable(small), isPreviewReadable(spread)]).toEqual([true, false]);
  });
});
