import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { ConnectionSidebar } from "@/features/connections/connection-sidebar.tsx";
import { useConnectionStore } from "@/features/connections/use-connection-store.ts";
import { mockCommands } from "@/test/tauri.ts";

type SidebarHandlers = {
  onEditConnection?: () => void;
  onOpenProjectSettings?: () => void;
  onOpenNode?: () => void;
  onNewQuery?: () => void;
  onViewDiagram?: () => void;
  onViewStructure?: () => void;
  onViewUsers?: () => void;
  onViewKeys?: () => void;
  onCreateDatabase?: () => void;
  onNewConnection?: () => void;
};

function Sidebar({
  onEditConnection = vi.fn(),
  onOpenProjectSettings = vi.fn(),
  onOpenNode = vi.fn(),
  onNewQuery = vi.fn(),
  onViewDiagram = vi.fn(),
  onViewStructure = vi.fn(),
  onViewUsers = vi.fn(),
  onViewKeys = vi.fn(),
  onCreateDatabase = vi.fn(),
  onNewConnection = vi.fn(),
}: SidebarHandlers): React.JSX.Element {
  const store = useConnectionStore();
  return (
    <ConnectionSidebar
      store={store}
      selection={null}
      onActivateConnection={vi.fn()}
      onOpenNode={onOpenNode}
      onNewQuery={onNewQuery}
      onViewDiagram={onViewDiagram}
      onViewStructure={onViewStructure}
      onViewUsers={onViewUsers}
      onViewKeys={onViewKeys}
      onCreateDatabase={onCreateDatabase}
      onOpenSettings={vi.fn()}
      onOpenProjectSettings={onOpenProjectSettings}
      onNewProject={vi.fn()}
      onNewConnection={onNewConnection}
      onEditConnection={onEditConnection}
      onCollapse={vi.fn()}
    />
  );
}

async function renderSidebar(
  handlers: SidebarHandlers = {},
  connection = /Local Postgres/,
): Promise<void> {
  render(
    <TooltipProvider>
      <Sidebar {...handlers} />
    </TooltipProvider>,
  );
  await screen.findByRole("button", { name: connection });
}

function mockShop(handlers: Parameters<typeof mockCommands>[0]): void {
  mockCommands({
    list_projects: () => [],
    list_connections: () => [
      {
        id: "c1",
        projectId: null,
        name: "Shop Dev",
        engine: "postgres",
        environment: null,
        aiAccess: "read",
        config: {
          endpoint: { kind: "server", host: "localhost", port: 54320, ssh: null },
          authMethod: "password",
          values: { database: "shop", user: "dbrew" },
          savedSecrets: ["password"],
        },
      },
    ],
    connections_to_reconnect: () => [],
    open_connection: () => ({ status: "connected" }),
    load_schema: () => [
      { id: "public", label: "public", kind: { type: "schema" }, detail: null, children: [] },
    ],
    ...handlers,
  });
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
    fireEvent.click(tree.getByRole("treeitem", { name: "public" }));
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

  it("opens the keys of a Redis connection, and offers nothing that needs tables", async () => {
    const onViewKeys = vi.fn();
    await renderSidebar({ onViewKeys });
    fireEvent.click(screen.getByRole("button", { name: /Local Redis/ }));
    fireEvent.click(screen.getByRole("treeitem", { name: /Database 0/ }));
    expect(onViewKeys).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: "local-redis" }),
    );

    fireEvent.contextMenu(screen.getByRole("button", { name: /Local Redis/ }));

    expect(await screen.findByRole("menuitem", { name: "Keys" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "New Query" })).toBeInTheDocument();
    for (const name of ["View Diagram", "Structure"]) {
      expect(screen.queryByRole("menuitem", { name })).not.toBeInTheDocument();
    }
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

  it("opens the users of a connection from its context menu", async () => {
    const onViewUsers = vi.fn();
    await renderSidebar({ onViewUsers });

    fireEvent.contextMenu(screen.getByRole("button", { name: /Local Postgres/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Users" }));

    expect(onViewUsers).toHaveBeenCalledWith(expect.objectContaining({ id: "local-postgres" }));
  });

  it("opens the diagram of a connection from its context menu", async () => {
    const onViewDiagram = vi.fn();
    await renderSidebar({ onViewDiagram });

    fireEvent.contextMenu(screen.getByRole("button", { name: /Local Postgres/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "View Diagram" }));

    expect(onViewDiagram).toHaveBeenCalledWith(expect.objectContaining({ id: "local-postgres" }));
  });

  it("asks to create a database on the server of an open connection", async () => {
    const onCreateDatabase = vi.fn();
    mockShop({});
    await renderSidebar({ onCreateDatabase }, /Shop Dev/);
    const connection = screen.getByRole("button", { name: /Shop Dev/ });
    fireEvent.click(connection);
    await screen.findByRole("tree", { name: "Shop Dev schema" });

    fireEvent.contextMenu(connection);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Create Database" }));

    expect(onCreateDatabase).toHaveBeenCalledWith(expect.objectContaining({ id: "c1" }));
  });

  it("does not offer to create a database before the connection is open", async () => {
    mockShop({});
    await renderSidebar({}, /Shop Dev/);

    fireEvent.contextMenu(screen.getByRole("button", { name: /Shop Dev/ }));

    expect(await screen.findByRole("menuitem", { name: "Create Database" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("opens the structure of a connection from its context menu", async () => {
    const onViewStructure = vi.fn();
    await renderSidebar({ onViewStructure });

    fireEvent.contextMenu(screen.getByRole("button", { name: /Local Postgres/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Structure" }));

    expect(onViewStructure).toHaveBeenCalledWith(
      expect.objectContaining({ id: "local-postgres" }),
      undefined,
    );
  });

  it.each([
    ["a schema", "public", "public"],
    ["a table", /^orders/, "public.orders"],
  ])("opens the structure of %s from the schema tree", async (_, name, nodeId) => {
    const onViewStructure = vi.fn();
    await renderSidebar({ onViewStructure });
    fireEvent.click(screen.getByRole("button", { name: /Local Postgres/ }));
    const tree = within(screen.getByRole("tree", { name: "Local Postgres schema" }));
    fireEvent.click(tree.getByRole("treeitem", { name: "public" }));

    fireEvent.contextMenu(tree.getByRole("treeitem", { name }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Structure" }));

    expect(onViewStructure).toHaveBeenCalledWith(
      expect.objectContaining({ id: "local-postgres" }),
      expect.objectContaining({ id: nodeId }),
    );
  });

  it("opens the source of a function from the schema tree", async () => {
    const onViewStructure = vi.fn();
    await renderSidebar({ onViewStructure });
    fireEvent.click(screen.getByRole("button", { name: /Local Postgres/ }));
    const tree = within(screen.getByRole("tree", { name: "Local Postgres schema" }));
    fireEvent.click(tree.getByRole("treeitem", { name: "public" }));
    fireEvent.click(tree.getByRole("treeitem", { name: "Functions" }));

    fireEvent.click(tree.getByRole("treeitem", { name: /^order_total/ }));

    expect(onViewStructure).toHaveBeenCalledWith(
      expect.objectContaining({ id: "local-postgres" }),
      expect.objectContaining({ kind: "function", label: "order_total" }),
    );
  });

  it("offers no structure for a folder of views", async () => {
    await renderSidebar();
    fireEvent.click(screen.getByRole("button", { name: /Local Postgres/ }));
    const tree = within(screen.getByRole("tree", { name: "Local Postgres schema" }));
    fireEvent.click(tree.getByRole("treeitem", { name: "public" }));

    fireEvent.contextMenu(tree.getByRole("treeitem", { name: "Views" }));
    await screen.findByRole("menuitem", { name: "Copy Name" });

    expect(screen.queryByRole("menuitem", { name: "Structure" })).not.toBeInTheDocument();
  });

  it("asks for a new connection in a project from its actions menu", async () => {
    const onNewConnection = vi.fn();
    await renderSidebar({ onNewConnection });

    fireEvent.click(screen.getAllByRole("button", { name: "Project Actions" })[0] ?? document.body);
    fireEvent.click(await screen.findByRole("menuitem", { name: "New Connection" }));

    expect(onNewConnection).toHaveBeenCalledWith({ projectId: "shop" });
  });

  it("offers a new project and a new connection on a right-click next to the tree", async () => {
    const onNewConnection = vi.fn();
    await renderSidebar({ onNewConnection });
    const empty = screen.getByRole("list", { name: "Projects" });

    fireEvent.contextMenu(empty);

    expect(await screen.findByRole("menuitem", { name: "New Project" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "New Connection" }));
    expect(onNewConnection).toHaveBeenCalledExactlyOnceWith({});
  });

  it("keeps the menu of a project on a right-click on the project", async () => {
    await renderSidebar();

    fireEvent.contextMenu(screen.getByRole("button", { name: /^Shop ?\d+$/, expanded: true }));

    expect(await screen.findByRole("menuitem", { name: "Project Settings" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "New Project" })).not.toBeInTheDocument();
  });

  it("leaves a right-click in a dialog of the tree alone", async () => {
    await renderSidebar();
    fireEvent.contextMenu(screen.getByRole("button", { name: /^Shop ?\d+$/, expanded: true }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete Project" }));
    const input = within(await screen.findByRole("dialog")).getByRole("textbox");

    const native = fireEvent.contextMenu(input);

    expect(native).toBe(true);
    expect(screen.queryByRole("menuitem", { name: "New Project" })).not.toBeInTheDocument();
  });

  it("opens the settings of a project from its actions menu", async () => {
    const onOpenProjectSettings = vi.fn();
    await renderSidebar({ onOpenProjectSettings });

    fireEvent.click(screen.getAllByRole("button", { name: "Project Actions" })[1] ?? document.body);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Project Settings" }));

    expect(onOpenProjectSettings).toHaveBeenCalledWith("analytics");
  });

  it("connects when a connection is opened and shows its schema", async () => {
    mockShop({});
    await renderSidebar({}, /Shop Dev/);

    fireEvent.click(screen.getByRole("button", { name: /Shop Dev/ }));

    const tree = within(await screen.findByRole("tree", { name: "Shop Dev schema" }));
    expect(tree.getByRole("treeitem", { name: "public" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Connected" })).toBeInTheDocument();
  });

  it("finds a table of a connected database and opens its folders", async () => {
    const column = (id: string, label: string) => ({
      id,
      label,
      kind: { type: "column", key: null, data: "number" },
      detail: "integer",
      children: [],
    });
    const table = (id: string, label: string) => ({
      id,
      label,
      kind: { type: "table" },
      detail: null,
      children: [column(`${id}.id`, "id")],
    });
    mockShop({
      load_schema: () => [
        {
          id: "public",
          label: "public",
          kind: { type: "schema" },
          detail: null,
          children: [table("public.orders", "orders"), table("public.customers", "customers")],
        },
      ],
    });
    await renderSidebar({}, /Shop Dev/);
    fireEvent.click(screen.getByRole("button", { name: /Shop Dev/ }));
    await screen.findByRole("img", { name: "Connected" });
    fireEvent.click(screen.getByRole("button", { name: /Shop Dev/ }));

    fireEvent.change(screen.getByRole("textbox", { name: "Search connections and tables" }), {
      target: { value: "ORD" },
    });

    const tree = within(screen.getByRole("tree", { name: "Shop Dev schema" }));
    expect(tree.getByRole("treeitem", { name: "orders" })).toBeInTheDocument();
    expect(tree.queryByRole("treeitem", { name: "customers" })).not.toBeInTheDocument();
    expect(tree.queryByRole("treeitem", { name: /^id/ })).not.toBeInTheDocument();
  });

  it("shows why connecting failed and offers to retry", async () => {
    mockShop({ open_connection: () => Promise.reject(new Error("database is starting up")) });
    await renderSidebar({}, /Shop Dev/);

    fireEvent.click(screen.getByRole("button", { name: /Shop Dev/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent("database is starting up");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("reloads the schema from the context menu of a connected connection", async () => {
    const loadSchema = vi.fn(() => []);
    mockShop({ load_schema: loadSchema });
    await renderSidebar({}, /Shop Dev/);
    fireEvent.click(screen.getByRole("button", { name: /Shop Dev/ }));
    await screen.findByRole("img", { name: "Connected" });

    fireEvent.contextMenu(screen.getByRole("button", { name: /Shop Dev/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Refresh" }));

    await waitFor(() => {
      expect(loadSchema).toHaveBeenCalledTimes(2);
    });
  });

  it("disconnects from the context menu", async () => {
    const closeConnection = vi.fn(() => null);
    mockShop({ close_connection: closeConnection });
    await renderSidebar({}, /Shop Dev/);
    fireEvent.click(screen.getByRole("button", { name: /Shop Dev/ }));
    await screen.findByRole("img", { name: "Connected" });

    fireEvent.contextMenu(screen.getByRole("button", { name: /Shop Dev/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Disconnect" }));

    await waitFor(() => {
      expect(closeConnection).toHaveBeenCalledWith({ id: "c1" });
    });
    expect(screen.queryByRole("img", { name: "Connected" })).not.toBeInTheDocument();
  });
});
