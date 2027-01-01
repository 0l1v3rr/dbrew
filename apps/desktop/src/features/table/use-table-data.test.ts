import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { TablePage } from "@/features/table/api.ts";
import { useTableData } from "@/features/table/use-table-data.ts";
import { mockCommands } from "@/test/tauri.ts";

const page: TablePage = {
  columns: [
    {
      name: "id",
      ident: "id",
      dataType: "int4",
      kind: "number",
      primaryKey: true,
      foreignKey: false,
      nullable: false,
      hasDefault: true,
      generated: false,
      values: null,
    },
  ],
  rows: [{ key: ["1"], values: ["1"] }],
  hasMore: false,
  estimatedRows: 1,
  readOnly: null,
};

describe("useTableData", () => {
  it("loads the first page with the given limit", async () => {
    const load = vi.fn(() => page);
    mockCommands({ load_table: load });

    const { result } = renderHook(() =>
      useTableData("c1", "public.orders", { limit: 500, filter: "" }, true),
    );

    await waitFor(() => {
      expect(result.current.rows).toEqual([{ key: '["1"]', values: { id: "1" } }]);
    });
    expect(load).toHaveBeenCalledWith({
      id: "c1",
      table: "public.orders",
      query: { columns: null, filter: "", sort: [], limit: 500, offset: 0 },
    });
  });

  it("does not load while it is disabled", () => {
    const load = vi.fn(() => page);
    mockCommands({ load_table: load });

    const { result } = renderHook(() =>
      useTableData("c1", "public.orders", { limit: 500, filter: "" }, false),
    );

    expect(load).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(false);
  });

  it("keeps the rows and reports the error when a filter fails", async () => {
    mockCommands({
      load_table: (args) => {
        if (JSON.stringify(args).includes("oops")) {
          throw new Error('column "oops" does not exist');
        }
        return page;
      },
    });
    const { result } = renderHook(() =>
      useTableData("c1", "public.orders", { limit: 500, filter: "" }, true),
    );
    await waitFor(() => {
      expect(result.current.rows).toHaveLength(1);
    });

    act(() => {
      result.current.run({ filter: "oops = 1" });
    });

    await waitFor(() => {
      expect(result.current.error).toBe('column "oops" does not exist');
    });
    expect(result.current.rows).toHaveLength(1);
  });

  it("loads again on reload", async () => {
    const load = vi.fn(() => page);
    mockCommands({ load_table: load });
    const { result } = renderHook(() =>
      useTableData("c1", "public.orders", { limit: 500, filter: "" }, true),
    );
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    act(() => {
      result.current.reload();
    });

    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2);
    });
  });
});
