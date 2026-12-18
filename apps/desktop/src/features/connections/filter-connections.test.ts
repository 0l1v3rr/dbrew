import { describe, expect, it } from "vitest";
import { filterConnections } from "@/features/connections/filter-connections.ts";
import type { Connection, ConnectionLayout, Project } from "@/features/connections/types.ts";

function connection(id: string, host: string, name?: string): Connection {
  return {
    id,
    name,
    engine: "postgres",
    host,
    database: id,
    aiAccess: "read",
    config: {
      endpoint: { kind: "file", path: id },
      authMethod: null,
      values: {},
      savedSecrets: [],
    },
    schema: [],
    status: "disconnected",
  };
}

const projects: Project[] = [{ id: "shop", name: "Shop", url: null, icon: null }];
const connections = new Map([
  ["shop-dev", connection("shop-dev", "localhost:5432")],
  ["shop-prod", connection("shop-prod", "db.shop.internal:5432", "Shop Production")],
  ["scratch", connection("scratch", "localhost:5433")],
]);
const layout: ConnectionLayout = { shop: ["shop-dev", "shop-prod"], ungrouped: ["scratch"] };

describe("filterConnections", () => {
  it("returns the full layout when the filter is empty", () => {
    expect(filterConnections(layout, projects, connections, "  ")).toBe(layout);
  });

  it("keeps every connection of a project whose name matches", () => {
    expect(filterConnections(layout, projects, connections, "shop")).toEqual({
      shop: ["shop-dev", "shop-prod"],
    });
  });

  it.each([
    ["name", "production", { shop: ["shop-prod"] }],
    ["host", "5433", { ungrouped: ["scratch"] }],
    ["database", "SHOP-DEV", { shop: ["shop-dev"] }],
  ])("matches connections by %s", (_field, filter, expected) => {
    expect(filterConnections(layout, projects, connections, filter)).toEqual(expected);
  });

  it("drops groups without a match", () => {
    expect(filterConnections(layout, projects, connections, "nothing")).toEqual({});
  });
});
