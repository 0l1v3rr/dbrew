import { describe, expect, it } from "vitest";
import type { SavedTab } from "@/features/settings/api.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import { defaultQuery, newQueryTab, toSqlTables } from "@/features/query/query-tabs.ts";

function queryTab(title: string): SavedTab {
  return { kind: "query", id: title, title, connectionId: "c1", nodeId: null, sql: "" };
}

describe("defaultQuery", () => {
  it("selects from the table the query was opened on", () => {
    expect(defaultQuery("sql", 'public."Weird Names"', 500)).toBe(
      'SELECT * FROM public."Weird Names" LIMIT 500;\n',
    );
  });

  it("leaves a placeholder when there is no table", () => {
    expect(defaultQuery("sql", null, 100)).toBe("SELECT * FROM table_name LIMIT 100;\n");
    expect(defaultQuery("redis", null, 100)).toBe("SCAN 0 MATCH * COUNT 100\n");
  });
});

describe("newQueryTab", () => {
  it("starts numbering at one", () => {
    const tab = newQueryTab([], "c1", "public.orders", "SELECT 1;");

    expect(tab).toMatchObject({
      kind: "query",
      title: "Query 1",
      connectionId: "c1",
      nodeId: "public.orders",
    });
  });

  it("numbers a tab after the highest open query", () => {
    const tabs = [queryTab("Query 1"), queryTab("Query 4"), queryTab("orders")];

    expect(newQueryTab(tabs, "c1", null, "").title).toBe("Query 5");
  });

  it("gives every tab its own id", () => {
    expect(newQueryTab([], "c1", null, "").id).not.toBe(newQueryTab([], "c1", null, "").id);
  });
});

describe("toSqlTables", () => {
  it("lists the tables and views of every schema with their columns", () => {
    const nodes: SchemaNode[] = [
      {
        id: "public",
        label: "public",
        kind: "folder",
        children: [
          {
            id: "public.orders",
            label: "orders",
            kind: "table",
            children: [{ id: "public.orders.id", label: "id", kind: "column", detail: "bigint" }],
          },
          {
            id: "public/views",
            label: "Views",
            kind: "folder",
            children: [{ id: "public.revenue", label: "revenue", kind: "view" }],
          },
          { id: "public.total()", label: "total", kind: "function" },
        ],
      },
    ];

    expect(toSqlTables(nodes)).toEqual([
      { name: "orders", columns: [{ name: "id", type: "bigint" }] },
      { name: "revenue", columns: [] },
    ]);
  });
});
