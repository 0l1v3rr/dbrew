import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UNGROUPED } from "@/features/connections/types.ts";
import { useConnectionStore } from "@/features/connections/use-connection-store.ts";

describe("useConnectionStore", () => {
  it("moves the connections of a deleted project out of it", () => {
    const { result } = renderHook(() => useConnectionStore());
    const shopConnections = result.current.layout.shop ?? [];

    act(() => {
      result.current.deleteProject("shop", false);
    });

    expect(result.current.projects.map((project) => project.id)).not.toContain("shop");
    expect(result.current.layout[UNGROUPED]).toEqual(expect.arrayContaining(shopConnections));
  });

  it("removes the connections with the project when asked to", () => {
    const { result } = renderHook(() => useConnectionStore());
    const ungrouped = result.current.layout[UNGROUPED];

    act(() => {
      result.current.deleteProject("shop", true);
    });

    expect(result.current.layout.shop).toBeUndefined();
    expect(result.current.layout[UNGROUPED]).toEqual(ungrouped);
  });

  it("moves a connection to the end of another project", () => {
    const { result } = renderHook(() => useConnectionStore());

    act(() => {
      result.current.moveConnection("shop-dev", "blog");
    });

    expect(result.current.layout.shop).not.toContain("shop-dev");
    expect(result.current.layout.blog?.at(-1)).toBe("shop-dev");
  });

  it("adds an empty project and returns its id", () => {
    const { result } = renderHook(() => useConnectionStore());
    let id = "";

    act(() => {
      id = result.current.addProject();
    });

    expect(result.current.projects.at(-1)).toEqual({ id, name: "New Project" });
    expect(result.current.layout[id]).toEqual([]);
  });
});
