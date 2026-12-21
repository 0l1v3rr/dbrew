import { describe, expect, it } from "vitest";
import {
  closeTabs,
  discardedChanges,
  duplicateTab,
  type TabsState,
} from "@/components/workspace-tabs/tab-actions.ts";

function state(activeId: string | null): TabsState<{ id: string; title: string }> {
  return {
    tabs: [
      { id: "a", title: "orders" },
      { id: "b", title: "customers" },
      { id: "c", title: "Query 1" },
    ],
    activeId,
  };
}

function ids(next: TabsState<{ id: string }>): string[] {
  return next.tabs.map((tab) => tab.id);
}

describe("closeTabs", () => {
  it("keeps the active tab when another tab closes", () => {
    const next = closeTabs(state("a"), (tab) => tab.id !== "b");

    expect(ids(next)).toEqual(["a", "c"]);
    expect(next.activeId).toBe("a");
  });

  it("activates the last remaining tab when the active tab closes", () => {
    const next = closeTabs(state("c"), (tab) => tab.id !== "c");

    expect(next.activeId).toBe("b");
  });

  it("keeps only the chosen tab when closing the others", () => {
    const next = closeTabs(state("a"), (tab) => tab.id === "b");

    expect(ids(next)).toEqual(["b"]);
    expect(next.activeId).toBe("b");
  });

  it("leaves no active tab when all tabs close", () => {
    const next = closeTabs(state("a"), () => false);

    expect(next).toEqual({ tabs: [], activeId: null });
  });
});

describe("duplicateTab", () => {
  it("adds an active copy at the end", () => {
    const next = duplicateTab(state("a"), { id: "a", title: "orders" }, "a2");

    expect(next.tabs.at(-1)).toEqual({ id: "a2", title: "orders (copy)" });
    expect(next.activeId).toBe("a2");
  });
});

describe("discardedChanges", () => {
  const pending = new Map([
    ["a", 2],
    ["c", 1],
  ]);

  it("counts the pending changes of the tabs that close", () => {
    const next = closeTabs(state("a"), (tab) => tab.id === "b");

    expect(discardedChanges(state("a"), next, pending)).toBe(3);
  });

  it("is zero when only clean tabs close", () => {
    const next = closeTabs(state("a"), (tab) => tab.id !== "b");

    expect(discardedChanges(state("a"), next, pending)).toBe(0);
  });
});
