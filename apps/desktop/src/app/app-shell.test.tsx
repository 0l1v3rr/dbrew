import { emit } from "@tauri-apps/api/event";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { McpConnectionDraft } from "@/features/mcp/api.ts";
import { AppShell } from "@/app/app-shell.tsx";
import { Toaster } from "@/components/ui/toast.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { mockCommands } from "@/test/tauri.ts";

// Monaco and the grid need more of a browser than jsdom is.
vi.mock("@/components/data-grid/data-grid.tsx", () => ({ DataGrid: () => null }));
vi.mock("@/components/sql-editor/sql-filter-input.tsx", () => ({ SqlFilterInput: () => null }));

const connection: McpConnectionDraft["connection"] = {
  projectId: null,
  name: "Shop",
  engine: "postgres",
  environment: null,
  aiAccess: "read",
  config: {
    endpoint: { kind: "server", host: "db.internal", port: 5432, ssh: null },
    authMethod: "password",
    values: { database: "shop", user: "app" },
    savedSecrets: ["password"],
  },
};

const draft: McpConnectionDraft = {
  id: 1,
  client: "claude-code",
  connectionId: null,
  connection,
  changes: [],
};

function renderShell(drafts: () => McpConnectionDraft[], answer: (args: unknown) => unknown): void {
  mockCommands({
    list_projects: () => [],
    list_connections: () => [],
    connections_to_reconnect: () => [],
    list_mcp_approvals: () => [],
    list_mcp_connection_drafts: drafts,
    list_mcp_diagrams: () => [],
    answer_mcp_connection_draft: answer,
    create_connection: () => ({ ...connection, id: "c1" }),
  });
  render(
    <TooltipProvider>
      <Toaster>
        <AppShell />
      </Toaster>
    </TooltipProvider>,
  );
}

describe("AppShell", () => {
  beforeEach(() => {
    // jsdom has neither, and the scroll areas need both.
    Element.prototype.getAnimations = () => [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  it("opens the connection an AI client filled in and answers with what was saved", async () => {
    const answer = vi.fn(() => null);
    renderShell(() => [draft], answer);

    expect(await screen.findByLabelText("Host")).toHaveValue("db.internal");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(screen.queryByLabelText("Host")).not.toBeInTheDocument();
    });
    expect(answer).toHaveBeenCalledExactlyOnceWith({ id: 1, saved: "c1" });
  });

  it("answers that nothing was saved when the form is closed", async () => {
    const answer = vi.fn(() => null);
    renderShell(() => [draft], answer);
    await screen.findByLabelText("Host");

    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    await waitFor(() => {
      expect(answer).toHaveBeenCalledExactlyOnceWith({ id: 1, saved: null });
    });
  });

  it("keeps what the user typed when the AI client gives up", async () => {
    let drafts = [draft];
    renderShell(
      () => drafts,
      () => null,
    );
    fireEvent.change(await screen.findByLabelText("Host"), { target: { value: "db2.internal" } });
    drafts = [];

    await act(() => emit("mcp-approvals-changed"));

    expect(screen.getByLabelText("Host")).toHaveValue("db2.internal");
  });

  it("creates a database and opens the connection that comes with it", async () => {
    const stored = [{ ...connection, id: "c1" }];
    const runQuery = vi.fn(() => ({ columns: [], rows: [], rowsAffected: 0 }));
    const openConnection = vi.fn(() => ({ status: "connected" }));
    mockCommands({
      list_projects: () => [],
      list_connections: () => stored,
      connections_to_reconnect: () => ["c1"],
      open_connection: openConnection,
      load_schema: () => [],
      list_mcp_approvals: () => [],
      list_mcp_connection_drafts: () => [],
      list_mcp_diagrams: () => [],
      load_database_options: () => ({
        encodings: [],
        defaultEncoding: "UTF8",
        defaultCollation: "C",
        showsEveryDatabase: false,
      }),
      structure_change_sql: () => 'CREATE DATABASE "analytics";',
      run_query: runQuery,
      add_database_connection: () => {
        stored.push({ ...connection, id: "c2", name: "analytics" });
        return "c2";
      },
    });
    render(
      <TooltipProvider>
        <Toaster>
          <AppShell />
        </Toaster>
      </TooltipProvider>,
    );
    await waitFor(() => {
      expect(openConnection).toHaveBeenCalled();
    });

    fireEvent.contextMenu(await screen.findByRole("button", { name: /Shop/, expanded: true }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Create Database" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "analytics" } });
    await screen.findByText(/CREATE DATABASE/);
    fireEvent.click(screen.getByRole("button", { name: "Create Database" }));

    expect(await screen.findByText("Created analytics")).toBeInTheDocument();
    expect(runQuery).toHaveBeenCalledWith(
      expect.objectContaining({ id: "c1", sql: 'CREATE DATABASE "analytics";' }),
    );
    await waitFor(() => {
      expect(openConnection).toHaveBeenLastCalledWith({
        id: "c2",
        secrets: null,
        trustedHostKey: null,
      });
    });
  });

  it("jumps to a table with Cmd+K, also from the SQL editor", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    const loadTable = vi.fn(() => new Promise(() => undefined));
    mockCommands({
      list_projects: () => [],
      list_connections: () => [{ ...connection, id: "c1" }],
      connections_to_reconnect: () => ["c1"],
      open_connection: () => ({ status: "connected" }),
      load_schema: () => [
        {
          id: "public",
          label: "public",
          kind: { type: "schema" },
          detail: null,
          children: [
            {
              id: "public.orders",
              label: "orders",
              kind: { type: "table" },
              detail: null,
              children: [],
            },
          ],
        },
      ],
      list_mcp_approvals: () => [],
      list_mcp_connection_drafts: () => [],
      list_mcp_diagrams: () => [],
      load_table: loadTable,
    });
    render(
      <TooltipProvider>
        <Toaster>
          <AppShell />
        </Toaster>
      </TooltipProvider>,
    );
    await screen.findByRole("treeitem", { name: /public/ });
    const editor = document.createElement("input");
    editor.addEventListener("keydown", (event) => {
      event.stopPropagation();
    });
    document.body.append(editor);

    fireEvent.keyDown(editor, { key: "k", ctrlKey: true });
    fireEvent.change(await screen.findByRole("combobox"), { target: { value: "shop ord" } });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });

    await waitFor(() => {
      expect(loadTable).toHaveBeenCalledWith(expect.objectContaining({ table: "public.orders" }));
    });
    editor.remove();
  });
});
