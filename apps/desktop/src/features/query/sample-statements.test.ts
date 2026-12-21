import { describe, expect, it } from "vitest";
import type { SchemaNode } from "@/features/connections/types.ts";
import { findSchemaNode, sampleStatements } from "@/features/query/sample-statements.ts";

const orders: SchemaNode = {
  id: 'public."Order Lines"',
  label: "Order Lines",
  kind: "table",
  children: [
    { id: 'public."Order Lines".id', label: "id", kind: "column" },
    { id: 'public."Order Lines"."Unit Price"', label: "Unit Price", kind: "column" },
  ],
};

const schema: SchemaNode[] = [
  { id: "public", label: "public", kind: "folder", children: [orders] },
];

describe("findSchemaNode", () => {
  it("finds a node at any depth", () => {
    expect(findSchemaNode(schema, orders.id)).toBe(orders);
  });

  it("returns nothing for an id the schema does not have", () => {
    expect(findSchemaNode(schema, "public.gone")).toBeNull();
  });
});

describe("sampleStatements", () => {
  it("writes one statement of every kind with the names the engine quoted, WHERE false without a key", () => {
    expect(sampleStatements(orders, 500)).toEqual([
      { label: "SELECT *", sql: 'SELECT * FROM public."Order Lines" LIMIT 500;' },
      {
        label: "SELECT",
        sql: 'SELECT id, "Unit Price"\nFROM public."Order Lines"\nLIMIT 500;',
      },
      {
        label: "INSERT",
        sql: `INSERT INTO public."Order Lines" (id, "Unit Price")\nVALUES ('[id]', '[Unit Price]');`,
      },
      {
        label: "UPDATE",
        sql: `UPDATE public."Order Lines"\nSET id = '[id]',\n    "Unit Price" = '[Unit Price]'\nWHERE false;`,
      },
      { label: "DELETE", sql: 'DELETE FROM public."Order Lines"\nWHERE false;' },
    ]);
  });

  it("updates and deletes by a single-column primary key", () => {
    const samples = sampleStatements(
      {
        ...orders,
        children: [
          { id: 'public."Order Lines".id', label: "id", kind: "column", key: "primary" },
          {
            id: 'public."Order Lines".order_id',
            label: "order_id",
            kind: "column",
            key: "foreign",
          },
        ],
      },
      500,
    );

    expect(samples.slice(3)).toEqual([
      {
        label: "UPDATE",
        sql: `UPDATE public."Order Lines"\nSET id = '[id]',\n    order_id = '[order_id]'\nWHERE id = '[id]';`,
      },
      { label: "DELETE", sql: `DELETE FROM public."Order Lines"\nWHERE id = '[id]';` },
    ]);
  });

  it("joins every column of a composite primary key with AND", () => {
    const samples = sampleStatements(
      {
        ...orders,
        children: [
          {
            id: 'public."Order Lines".order_id',
            label: "order_id",
            kind: "column",
            key: "primary",
          },
          { id: 'public."Order Lines"."Unit Price"', label: "Unit Price", kind: "column" },
          {
            id: 'public."Order Lines"."Line No"',
            label: "Line No",
            kind: "column",
            key: "primary",
          },
        ],
      },
      500,
    );

    expect(samples.at(-1)).toEqual({
      label: "DELETE",
      sql: `DELETE FROM public."Order Lines"\nWHERE order_id = '[order_id]' AND "Line No" = '[Line No]';`,
    });
  });

  it("has no samples for a table without columns", () => {
    expect(sampleStatements({ id: "public.empty", label: "empty", kind: "table" }, 500)).toEqual(
      [],
    );
  });
});
