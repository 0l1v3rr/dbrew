import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useRowCounts } from "@/features/table/use-row-counts.ts";
import { mockCommands } from "@/test/tauri.ts";

describe("useRowCounts", () => {
  it("counts a table and a filter apart", async () => {
    mockCommands({
      count_rows: (args) => (JSON.stringify(args).includes("paid") ? 3 : 10),
    });
    const { result } = renderHook(() => useRowCounts("c1"));

    act(() => {
      result.current.start("orders");
      result.current.start("orders", "paid");
    });

    await waitFor(() => {
      expect([result.current.get("orders"), result.current.get("orders", "paid")]).toEqual([
        { rows: 10 },
        { rows: 3 },
      ]);
    });
  });

  it("stops a count on the server and shows nothing of it", async () => {
    let answer: (rows: number) => void = vi.fn();
    const stop = vi.fn(() => null);
    mockCommands({
      count_rows: () =>
        new Promise<number>((resolve) => {
          answer = resolve;
        }),
      stop_query: stop,
    });
    const { result } = renderHook(() => useRowCounts("c1"));
    act(() => {
      result.current.start("orders");
    });
    const running = result.current.get("orders");

    await act(async () => {
      result.current.stop("orders");
      await Promise.resolve();
      answer(10);
    });

    expect(running).toHaveProperty("runId");
    expect(stop).toHaveBeenCalledExactlyOnceWith({ id: "c1", ...running });
    expect(result.current.get("orders")).toBeUndefined();
  });

  it("forgets a count when it is cleared or fails", async () => {
    let fails = false;
    mockCommands({
      count_rows: () => {
        if (fails) {
          throw new Error("permission denied for table orders");
        }
        return 10;
      },
    });
    const { result } = renderHook(() => useRowCounts("c1"));
    act(() => {
      result.current.start("orders");
    });
    await waitFor(() => {
      expect(result.current.get("orders")).toEqual({ rows: 10 });
    });

    act(() => {
      result.current.clear();
    });
    const cleared = result.current.get("orders");
    fails = true;
    act(() => {
      result.current.start("orders");
    });

    expect(cleared).toBeUndefined();
    await waitFor(() => {
      expect(result.current.get("orders")).toBeUndefined();
    });
  });
});
