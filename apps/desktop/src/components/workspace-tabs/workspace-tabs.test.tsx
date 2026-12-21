import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkspaceTabs } from "@/components/workspace-tabs/workspace-tabs.tsx";

const tabs = [
  { id: "a", title: "orders" },
  { id: "b", title: "Query 1", dirty: true },
];

describe("WorkspaceTabs", () => {
  it("marks the active tab as selected", () => {
    render(<WorkspaceTabs tabs={tabs} activeId="b" onActivate={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getByRole("tab", { name: "Query 1" })).toHaveAttribute("aria-selected", "true");
  });

  it("closes a tab with a middle click", () => {
    const onClose = vi.fn();
    render(<WorkspaceTabs tabs={tabs} activeId="a" onActivate={vi.fn()} onClose={onClose} />);

    fireEvent(
      screen.getByRole("tab", { name: "orders" }),
      new MouseEvent("auxclick", { bubbles: true, button: 1 }),
    );

    expect(onClose).toHaveBeenCalledWith("a");
  });

  it("shows a dot on a tab with unsaved changes only", () => {
    render(<WorkspaceTabs tabs={tabs} activeId="a" onActivate={vi.fn()} onClose={vi.fn()} />);

    expect(screen.getAllByRole("img", { name: "Unsaved Changes" })).toHaveLength(1);
  });
});
