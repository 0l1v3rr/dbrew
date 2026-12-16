import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { ConnectionSidebar } from "@/features/connections/connection-sidebar.tsx";
import { useConnectionStore } from "@/features/connections/use-connection-store.ts";

function renderSidebar(onOpenProjectSettings = vi.fn()): void {
  const { result } = renderHook(() => useConnectionStore());
  render(
    <TooltipProvider>
      <ConnectionSidebar
        store={result.current}
        activeConnectionId={null}
        onActivateConnection={vi.fn()}
        onOpenNode={vi.fn()}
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

    fireEvent.change(screen.getByRole("textbox", { name: "Search connections" }), {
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

  it("opens the settings of a project from its settings button", () => {
    const onOpenProjectSettings = vi.fn();
    renderSidebar(onOpenProjectSettings);

    fireEvent.click(
      screen.getAllByRole("button", { name: "Project Settings" })[1] ?? document.body,
    );

    expect(onOpenProjectSettings).toHaveBeenCalledWith("analytics");
  });
});
