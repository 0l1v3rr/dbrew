import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ForeignKey } from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import { demoForeignKeys, demoTableDetails } from "@/features/demo/demo-schema.ts";
import type { TableDetails } from "@/features/diagram/diagram-model.ts";
import { useDiagramData } from "@/features/diagram/use-diagram-data.ts";
import { mockCommands } from "@/test/tauri.ts";

const schema: SchemaNode[] = [];
const keys: ForeignKey[] = [
  {
    table: "public.orders",
    columns: ["customer_id"],
    references: "public.customers",
    referencedColumns: ["id"],
    unique: false,
    nullable: false,
  },
];
const details: TableDetails[] = [
  {
    table: "public.orders",
    rows: 12,
    columns: [{ name: "customer_id", nullable: false, unique: false, indexed: true }],
  },
];

describe("useDiagramData", () => {
  it("loads the foreign keys and table details of the connection", async () => {
    const loadKeys = vi.fn(() => keys);
    const loadDetails = vi.fn(() => details);
    mockCommands({ load_foreign_keys: loadKeys, load_table_details: loadDetails });

    const { result } = renderHook(() => useDiagramData("c1", schema, true));

    expect(result.current.loading).toBe(true);
    await waitFor(() => {
      expect(result.current).toEqual({ keys, details, error: null, loading: false });
    });
    expect(loadKeys).toHaveBeenCalledWith({ id: "c1" });
    expect(loadDetails).toHaveBeenCalledWith({ id: "c1" });
  });

  it("loads them again when the schema was refreshed", async () => {
    const load = vi.fn(() => keys);
    mockCommands({ load_foreign_keys: load, load_table_details: () => details });
    const { result, rerender } = renderHook(({ nodes }) => useDiagramData("c1", nodes, true), {
      initialProps: { nodes: schema },
    });
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    rerender({ nodes: [] });

    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2);
    });
  });

  it("reports the database message when loading fails", async () => {
    mockCommands({
      load_foreign_keys: () => keys,
      load_table_details: () => {
        throw new Error("permission denied for table pg_index");
      },
    });

    const { result } = renderHook(() => useDiagramData("c1", schema, true));

    await waitFor(() => {
      expect(result.current).toEqual({
        keys: [],
        details: [],
        error: "permission denied for table pg_index",
        loading: false,
      });
    });
  });

  it("does not load while the connection is closed", () => {
    const load = vi.fn(() => keys);
    mockCommands({ load_foreign_keys: load, load_table_details: () => details });

    const { result } = renderHook(() => useDiagramData("c1", schema, false));

    expect(load).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
  });

  it("shows the demo keys and details outside the desktop app", async () => {
    const { result } = renderHook(() => useDiagramData("shop-dev", schema, true));

    await waitFor(() => {
      expect(result.current).toMatchObject({ keys: demoForeignKeys, details: demoTableDetails });
    });
  });
});
