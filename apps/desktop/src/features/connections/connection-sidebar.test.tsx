import { fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { ConnectionSidebar } from "@/features/connections/connection-sidebar.tsx";
import { useConnectionStore } from "@/features/connections/use-connection-store.ts";

function renderSidebar({ onOpenProjectSettings = vi.fn(), onOpenNode = vi.fn() } = {}): void {
  const { result } = renderHook(() => useConnectionStore());
  render(
    <TooltipProvider>
      <ConnectionSidebar
        store={result.current}
        selection={null}
        onActivateConnection={vi.fn()}
        onOpenNode={onOpenNode}
        onOpenSettings={vi.fn()}
        onOpenProjectSettings={onOpenProjectSettings}
        onCollapse={vi.fn()}
      />
    </TooltipProvider>,
  );
}

describe("ConnectionSidebar", () => {
  it("shows only the connections that match the search", () => {
    renderSidebar();

    fireEvent.change(screen.getByRole("textbox", { name: /Search connections/ }), {
      target: { value: "staging" },
    });

    expect(
      screen.getByRole("button", { name: /staging\.analytics\.internal/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^MySQL analytics prod/ })).not.toBeInTheDocument();
  });

  it("shows the schema when a connection is opened", () => {
    renderSidebar();

    fireEvent.click(screen.getByRole("button", { name: /Local Postgres/ }));

    expect(screen.getByRole("tree", { name: "Local Postgres schema" })).toBeInTheDocument();
  });

  it("opens a table but not a column from the schema tree", () => {
    const onOpenNode = vi.fn();
    renderSidebar({ onOpenNode });
    fireEvent.click(screen.getByRole("button", { name: /Local Postgres/ }));
    const tree = within(screen.getByRole("tree", { name: "Local Postgres schema" }));
    fireEvent.doubleClick(tree.getByRole("treeitem", { name: "public" }));
    fireEvent.doubleClick(tree.getByRole("treeitem", { name: /^orders/ }));

    fireEvent.click(tree.getByRole("treeitem", { name: /^customer_id/ }));
    fireEvent.doubleClick(tree.getByRole("treeitem", { name: /^customer_id/ }));
    fireEvent.click(tree.getByRole("treeitem", { name: /^customers/ }));

    expect(onOpenNode).toHaveBeenCalledTimes(1);
    expect(onOpenNode).toHaveBeenCalledWith(
      expect.objectContaining({ id: "local-postgres" }),
      expect.objectContaining({ label: "customers" }),
    );
  });

  it("opens the settings of a project from its actions menu", async () => {
    const onOpenProjectSettings = vi.fn();
    renderSidebar({ onOpenProjectSettings });

    fireEvent.click(screen.getAllByRole("button", { name: "Project Actions" })[1] ?? document.body);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Project Settings" }));

    expect(onOpenProjectSettings).toHaveBeenCalledWith("analytics");
  });
});
