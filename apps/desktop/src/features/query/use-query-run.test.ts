import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { QueryResult } from "@/bindings.gen.ts";
import { useQueryRun } from "@/features/query/use-query-run.ts";
import { mockCommands } from "@/test/tauri.ts";

const rows: QueryResult = {
  columns: [{ name: "id", dataType: "bigint", kind: "number" }],
  rows: [["1"]],
  truncated: false,
  rowsAffected: 0,
};

describe("useQueryRun", () => {
  it("runs the SQL on the connection and keeps the result", async () => {
    const runQuery = vi.fn(() => rows);
    mockCommands({ unfiltered_writes: () => [], run_query: runQuery });
    const onDone = vi.fn();
    const { result } = renderHook(() => useQueryRun("c1", onDone));

    act(() => {
      result.current.run("SELECT 1");
    });

    await waitFor(() => {
      expect(result.current.result).toEqual(rows);
    });
    expect(runQuery).toHaveBeenCalledWith(expect.objectContaining({ id: "c1", sql: "SELECT 1" }));
    expect(onDone).toHaveBeenCalledWith(rows);
  });

  it("shows the message of the database when the SQL fails", async () => {
    mockCommands({
      unfiltered_writes: () => [],
      run_query: () => {
        throw new Error('relation "nowhere" does not exist');
      },
    });
    const { result } = renderHook(() => useQueryRun("c1", vi.fn()));

    act(() => {
      result.current.run("SELECT * FROM nowhere");
    });

    await waitFor(() => {
      expect(result.current.error).toBe('relation "nowhere" does not exist');
    });
    expect(result.current.result).toBeNull();
  });

  it("does not start a second run while one is running", async () => {
    const runQuery = vi.fn(() => new Promise(() => undefined));
    mockCommands({ unfiltered_writes: () => [], run_query: runQuery });
    const { result } = renderHook(() => useQueryRun("c1", vi.fn()));

    act(() => {
      result.current.run("SELECT 1");
      result.current.run("SELECT 2");
    });

    await waitFor(() => {
      expect(result.current.running).toBe(true);
    });
    expect(runQuery).toHaveBeenCalledTimes(1);
  });

  it("stops the run it started and marks the failure as stopped", async () => {
    let cancel = (): void => undefined;
    const stopQuery = vi.fn<(args: unknown) => null>(() => {
      cancel();
      return null;
    });
    const runQuery = vi.fn<(args: unknown) => Promise<unknown>>(
      () =>
        new Promise((_resolve, reject) => {
          cancel = () => {
            reject(new Error("canceling statement due to user request"));
          };
        }),
    );
    mockCommands({ unfiltered_writes: () => [], run_query: runQuery, stop_query: stopQuery });
    const { result } = renderHook(() => useQueryRun("c1", vi.fn()));

    act(() => {
      result.current.run("SELECT pg_sleep(30)");
    });
    await waitFor(() => {
      expect(result.current.running).toBe(true);
    });
    act(() => {
      result.current.stop();
    });

    await waitFor(() => {
      expect(result.current.stopped).toBe(true);
    });
    expect(stopQuery).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }));
    expect(runQuery).toHaveBeenCalledWith(expect.objectContaining(stopQuery.mock.calls[0]?.[0]));
    expect(result.current.error).toBe("canceling statement due to user request");
    expect(result.current.running).toBe(false);
  });

  it("asks before it runs a statement without a WHERE", async () => {
    const runQuery = vi.fn(() => rows);
    mockCommands({ unfiltered_writes: () => ["DELETE FROM orders"], run_query: runQuery });
    const { result } = renderHook(() => useQueryRun("c1", vi.fn()));

    act(() => {
      result.current.run("DELETE FROM orders;");
    });

    await waitFor(() => {
      expect(result.current.unfiltered).toEqual(["DELETE FROM orders"]);
    });
    expect(result.current.running).toBe(false);
    expect(runQuery).not.toHaveBeenCalled();
  });

  it("runs exactly the SQL it asked about", async () => {
    const runQuery = vi.fn(() => rows);
    mockCommands({ unfiltered_writes: () => ["DELETE FROM orders"], run_query: runQuery });
    const { result } = renderHook(() => useQueryRun("c1", vi.fn()));
    act(() => {
      result.current.run("SELECT 1; DELETE FROM orders;");
    });
    await waitFor(() => {
      expect(result.current.unfiltered).not.toBeNull();
    });

    act(() => {
      result.current.runAnyway();
    });

    await waitFor(() => {
      expect(result.current.result).toEqual(rows);
    });
    expect(result.current.unfiltered).toBeNull();
    expect(runQuery).toHaveBeenCalledWith(
      expect.objectContaining({ sql: "SELECT 1; DELETE FROM orders;" }),
    );
  });

  it("runs nothing after Cancel, and can run again", async () => {
    const runQuery = vi.fn(() => rows);
    const risky = vi.fn(() => ["DELETE FROM orders"]);
    mockCommands({ unfiltered_writes: risky, run_query: runQuery });
    const { result } = renderHook(() => useQueryRun("c1", vi.fn()));
    act(() => {
      result.current.run("DELETE FROM orders");
    });
    await waitFor(() => {
      expect(result.current.unfiltered).not.toBeNull();
    });

    act(() => {
      result.current.cancel();
    });
    expect(runQuery).not.toHaveBeenCalled();
    risky.mockReturnValue([]);
    act(() => {
      result.current.run("SELECT 1");
    });

    await waitFor(() => {
      expect(runQuery).toHaveBeenCalledTimes(1);
    });
    expect(runQuery).toHaveBeenCalledWith(expect.objectContaining({ sql: "SELECT 1" }));
  });

  it("runs nothing when the SQL could not be checked", async () => {
    const runQuery = vi.fn(() => rows);
    mockCommands({
      unfiltered_writes: () => {
        throw new Error("the connection is not open");
      },
      run_query: runQuery,
    });
    const { result } = renderHook(() => useQueryRun("c1", vi.fn()));

    act(() => {
      result.current.run("DELETE FROM orders");
    });

    await waitFor(() => {
      expect(result.current.error).toBe("the connection is not open");
    });
    expect(runQuery).not.toHaveBeenCalled();
  });

  it("has nothing to stop when no run is going", () => {
    const stopQuery = vi.fn();
    mockCommands({ stop_query: stopQuery });
    const { result } = renderHook(() => useQueryRun("c1", vi.fn()));

    act(() => {
      result.current.stop();
    });

    expect(stopQuery).not.toHaveBeenCalled();
  });
});
