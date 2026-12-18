import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSavedTabs } from "@/app/use-saved-tabs.ts";
import { mockCommands } from "@/test/tauri.ts";

const saved = {
  tabs: [
    {
      kind: "table",
      id: "c1:public.orders",
      title: "orders",
      connectionId: "c1",
      nodeId: "public.orders",
    },
    {
      kind: "query",
      id: "c1:query:1",
      title: "Query 1",
      connectionId: "c1",
      nodeId: null,
      sql: "SELECT 1;",
    },
  ],
  activeId: "c1:public.orders",
};

describe("useSavedTabs", () => {
  it("opens the tabs of the last session", async () => {
    mockCommands({ tabs_to_restore: () => saved, set_tabs: () => null });

    const { result } = renderHook(() => useSavedTabs());

    await waitFor(() => {
      expect(result.current[0]).toEqual(saved);
    });
  });

  it("saves the tabs when they change", async () => {
    const setTabs = vi.fn(() => null);
    mockCommands({ tabs_to_restore: () => saved, set_tabs: setTabs });
    const { result } = renderHook(() => useSavedTabs());
    await waitFor(() => {
      expect(result.current[0]).toEqual(saved);
    });

    act(() => {
      result.current[1]({ tabs: [], activeId: null });
    });

    await waitFor(() => {
      expect(setTabs).toHaveBeenLastCalledWith({ tabs: { tabs: [], activeId: null } });
    });
  });

  it("does not overwrite the saved tabs before they are loaded", () => {
    const setTabs = vi.fn(() => null);
    mockCommands({ tabs_to_restore: () => new Promise(() => undefined), set_tabs: setTabs });

    renderHook(() => useSavedTabs());

    expect(setTabs).not.toHaveBeenCalled();
  });
});
