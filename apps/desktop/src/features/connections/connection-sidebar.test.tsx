import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { ConnectionSidebar } from "@/features/connections/connection-sidebar.tsx";
import { useConnectionStore } from "@/features/connections/use-connection-store.ts";

type SidebarHandlers = {
  onEditConnection?: () => void;
  onOpenProjectSettings?: () => void;
  onOpenNode?: () => void;
  onNewConnection?: () => void;
};

function Sidebar({
  onEditConnection = vi.fn(),
  onOpenProjectSettings = vi.fn(),
  onOpenNode = vi.fn(),
  onNewConnection = vi.fn(),
}: SidebarHandlers): React.JSX.Element {
  const store = useConnectionStore();
  return (
    <ConnectionSidebar
      store={store}
      selection={null}
      onActivateConnection={vi.fn()}
      onOpenNode={onOpenNode}
      onOpenSettings={vi.fn()}
      onOpenProjectSettings={onOpenProjectSettings}
      onNewConnection={onNewConnection}
      onEditConnection={onEditConnection}
      onCollapse={vi.fn()}
    />
  );
}

async function renderSidebar(handlers: SidebarHandlers = {}): Promise<void> {
  render(
    <TooltipProvider>
      <Sidebar {...handlers} />
    </TooltipProvider>,
  );
  await screen.findByRole("button", { name: /Local Postgres/ });
}

describe("ConnectionSidebar", () => {
  it("shows only the connections that match the search", async () => {
    await renderSidebar();

    fireEvent.change(screen.getByRole("textbox", { name: /Search connections/ }), {
      target: { value: "staging" },
    });

    expect(
      screen.getByRole("button", { name: /staging\.analytics\.internal/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^MySQL analytics prod/ })).not.toBeInTheDocument();
  });

  it("shows the schema when a connection is opened", async () => {
    await renderSidebar();

    fireEvent.click(screen.getByRole("button", { name: /Local Postgres/ }));

    expect(screen.getByRole("tree", { name: "Local Postgres schema" })).toBeInTheDocument();
  });

  it("opens a table but not a column from the schema tree", async () => {
    const onOpenNode = vi.fn();
    await renderSidebar({ onOpenNode });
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

  it("asks to edit a connection from its context menu", async () => {
    const onEditConnection = vi.fn();
    await renderSidebar({ onEditConnection });

    fireEvent.contextMenu(screen.getByRole("button", { name: /Local Postgres/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit Connection" }));

    expect(onEditConnection).toHaveBeenCalledWith(
      expect.objectContaining({ id: "local-postgres" }),
      null,
    );
  });

  it("asks for a new connection in a project from its actions menu", async () => {
    const onNewConnection = vi.fn();
    await renderSidebar({ onNewConnection });

    fireEvent.click(screen.getAllByRole("button", { name: "Project Actions" })[0] ?? document.body);
    fireEvent.click(await screen.findByRole("menuitem", { name: "New Connection" }));

    expect(onNewConnection).toHaveBeenCalledWith({ projectId: "shop" });
  });

  it("opens the settings of a project from its actions menu", async () => {
    const onOpenProjectSettings = vi.fn();
    await renderSidebar({ onOpenProjectSettings });

    fireEvent.click(screen.getAllByRole("button", { name: "Project Actions" })[1] ?? document.body);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Project Settings" }));

    expect(onOpenProjectSettings).toHaveBeenCalledWith("analytics");
  });
});
