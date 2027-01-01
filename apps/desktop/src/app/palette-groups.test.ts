import { TableIcon } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { paletteGroups, type PaletteContext } from "@/app/palette-groups.tsx";
import { searchItems } from "@/features/command-palette/search-items.ts";
import type { Connection, SchemaNode } from "@/features/connections/types.ts";

const orders: SchemaNode = { id: "public.orders", label: "orders", kind: "table", icon: TableIcon };

const shop: Connection = {
  id: "c1",
  name: "Shop",
  engine: "postgres",
  host: "localhost:5432",
  database: "shop_db",
  aiAccess: "read",
  config: {
    endpoint: { kind: "server", host: "localhost", port: 5432, ssh: null },
    authMethod: "password",
    values: {},
    savedSecrets: [],
  },
  schema: [{ id: "public", label: "public", kind: "schema", icon: TableIcon, children: [orders] }],
  status: "connected",
};

function context(overrides: Partial<PaletteContext> = {}): PaletteContext {
  return {
    tabs: [],
    connections: [shop],
    active: shop,
    projectOf: () => "My Project",
    onPickTab: vi.fn(),
    onOpenTable: vi.fn(),
    onOpenStructure: vi.fn(),
    onOpenConnection: vi.fn(),
    onNewQuery: vi.fn(),
    onNewConnection: vi.fn(),
    onNewProject: vi.fn(),
    onOpenSettings: vi.fn(),
    ...overrides,
  };
}

function find(given: PaletteContext, query: string) {
  return paletteGroups(given).flatMap(({ heading, items }) =>
    searchItems(items, query).map((item) => ({ heading, item })),
  );
}

describe("paletteGroups", () => {
  it("finds only the structure of a table with the word structure", () => {
    const given = context();

    const found = find(given, "structure orders");
    found[0]?.item.onSelect();

    expect(found.map(({ heading }) => heading)).toEqual(["Structure"]);
    expect(given.onOpenStructure).toHaveBeenCalledExactlyOnceWith(shop, orders);
  });

  it("offers the structure of the active connection", () => {
    const given = context();

    const action = find(given, "structure").find(({ heading }) => heading === "Actions");
    action?.item.onSelect();

    expect(given.onOpenStructure).toHaveBeenCalledExactlyOnceWith(shop);
  });

  it("offers no structure where there are no tables", () => {
    const keys = { ...shop, schema: [] };

    expect(find(context({ connections: [keys], active: keys }), "structure")).toEqual([]);
  });
});
