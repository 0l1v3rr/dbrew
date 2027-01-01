import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TablePage } from "@/features/table/api.ts";
import { useAutoRefresh } from "@/features/table/use-auto-refresh.ts";
import { useTableData } from "@/features/table/use-table-data.ts";
import { mockCommands } from "@/test/tauri.ts";

const page: TablePage = {
  columns: [],
  rows: [],
  hasMore: false,
  estimatedRows: 0,
  readOnly: null,
};

describe("useAutoRefresh", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reloads after the interval", () => {
    const reload = vi.fn();
    renderHook(() => {
      useAutoRefresh(5, true, reload);
    });

    vi.advanceTimersByTime(4999);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("does nothing while it is off", () => {
    const reload = vi.fn();
    renderHook(() => {
      useAutoRefresh(0, true, reload);
    });

    vi.advanceTimersByTime(60_000);

    expect(reload).not.toHaveBeenCalled();
  });

  it("pauses while it is not ready and starts over when it is", () => {
    const reload = vi.fn();
    const { rerender } = renderHook(
      ({ ready }) => {
        useAutoRefresh(10, ready, reload);
      },
      { initialProps: { ready: true } },
    );
    vi.advanceTimersByTime(9000);

    rerender({ ready: false });
    vi.advanceTimersByTime(60_000);
    expect(reload).not.toHaveBeenCalled();
    rerender({ ready: true });
    vi.advanceTimersByTime(10_000);

    expect(reload).toHaveBeenCalledOnce();
  });

  it("stops when the tab closes", () => {
    const reload = vi.fn();
    const { unmount } = renderHook(() => {
      useAutoRefresh(5, true, reload);
    });

    unmount();
    vi.advanceTimersByTime(60_000);

    expect(reload).not.toHaveBeenCalled();
  });

  it("starts no reload while the previous one is still running", async () => {
    const load = vi.fn(() => (load.mock.calls.length === 1 ? page : new Promise(() => {})));
    mockCommands({ load_table: load });
    renderHook(() => {
      const data = useTableData("c1", "public.orders", { limit: 500, filter: "" }, true);
      useAutoRefresh(5, !data.loading, data.reload);
    });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(load).toHaveBeenCalledOnce();

    for (let step = 0; step < 6; step++) {
      await act(() => vi.advanceTimersByTimeAsync(5000));
    }

    expect(load).toHaveBeenCalledTimes(2);
  });
});
