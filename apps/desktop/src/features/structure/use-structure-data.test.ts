import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SchemaNode } from "@/features/connections/types.ts";
import type { SchemaStructure, TableStructure } from "@/features/structure/api.ts";
import { useStructureData } from "@/features/structure/use-structure-data.ts";
import { mockCommands } from "@/test/tauri.ts";

const schema: SchemaNode[] = [];
const structure: SchemaStructure = {
  properties: [],
  relations: [],
  support: {
    cascade: true,
    restartIdentity: true,
    comments: true,
    autoIncrement: true,
    alter: true,
    types: ["bigint", "text"],
  },
  canCreate: true,
};
const table: TableStructure = { columns: [], indexes: [], foreignKeys: [], checks: [] };
const list = { schemaId: "public", tableId: null };

describe("useStructureData", () => {
  it("loads the schema of the location", async () => {
    const load = vi.fn(() => structure);
    mockCommands({ load_schema_structure: load });

    const { result } = renderHook(() => useStructureData("c1", schema, list, 0, true));

    expect(result.current.loading).toBe(true);
    await waitFor(() => {
      expect(result.current).toEqual({ structure, table: null, error: null, loading: false });
    });
    expect(load).toHaveBeenCalledExactlyOnceWith({ id: "c1", schema: "public" });
  });

  it("loads the table too when the location is on one", async () => {
    const load = vi.fn(() => table);
    mockCommands({ load_schema_structure: () => structure, load_table_structure: load });

    const { result } = renderHook(() =>
      useStructureData("c1", schema, { schemaId: "public", tableId: "public.orders" }, 0, true),
    );

    await waitFor(() => {
      expect(result.current.table).toEqual(table);
    });
    expect(load).toHaveBeenCalledExactlyOnceWith({ id: "c1", table: "public.orders" });
  });

  it("loads again on a reload and when the schema tree was refreshed", async () => {
    const load = vi.fn(() => structure);
    mockCommands({ load_schema_structure: load });
    const { result, rerender } = renderHook(
      ({ nodes, reloads }) => useStructureData("c1", nodes, list, reloads, true),
      { initialProps: { nodes: schema, reloads: 0 } },
    );
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    rerender({ nodes: schema, reloads: 1 });
    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2);
    });
    rerender({ nodes: [], reloads: 1 });

    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(3);
    });
    expect(result.current.structure).toEqual(structure);
  });

  it("reports the database message when loading fails", async () => {
    mockCommands({
      load_schema_structure: () => {
        throw new Error("schema public does not exist");
      },
    });

    const { result } = renderHook(() => useStructureData("c1", schema, list, 0, true));

    await waitFor(() => {
      expect(result.current).toEqual({
        structure: null,
        table: null,
        error: "schema public does not exist",
        loading: false,
      });
    });
  });

  it("does not load while the connection is closed or has no schema", () => {
    const load = vi.fn(() => structure);
    mockCommands({ load_schema_structure: load });

    const closed = renderHook(() => useStructureData("c1", schema, list, 0, false));
    const empty = renderHook(() =>
      useStructureData("c1", schema, { schemaId: null, tableId: null }, 0, true),
    );

    expect([closed.result.current.loading, empty.result.current.loading]).toEqual([false, false]);
    expect(load).not.toHaveBeenCalled();
  });

  it("shows the demo structure outside the desktop app", async () => {
    const { result } = renderHook(() => useStructureData("shop-dev", schema, list, 0, true));

    await waitFor(() => {
      expect(result.current.structure?.relations.map((entry) => entry.name)).toContain("orders");
    });
  });
});
