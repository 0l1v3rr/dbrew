import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TablePage_Serialize } from "@/bindings.gen.ts";
import type { DataGridProps } from "@/components/data-grid/data-grid.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import type { Connection } from "@/features/connections/types.ts";
import { TableView } from "@/features/table/table-view.tsx";
import { mockCommands } from "@/test/tauri.ts";

// The grid draws on a canvas, which jsdom does not have.
vi.mock("@/components/data-grid/data-grid.tsx", () => ({
  DataGrid: ({ rows, onDeleteRows }: DataGridProps) => (
    <button
      type="button"
      onClick={() => {
        onDeleteRows?.(rows.map((row) => row.key));
      }}
    >
      Delete All Rows
    </button>
  ),
}));
vi.mock("@/components/sql-editor/sql-filter-input.tsx", () => ({ SqlFilterInput: () => null }));

const page: TablePage_Serialize = {
  columns: [
    {
      name: "id",
      ident: "id",
      dataType: "bigint",
      kind: "number",
      primaryKey: true,
      foreignKey: false,
      nullable: false,
      hasDefault: true,
      generated: false,
    },
  ],
  rows: [{ key: ["7"], values: ["7"] }],
  hasMore: false,
  estimatedRows: 1,
  readOnly: null,
};

const insertSql = "INSERT INTO public.orders DEFAULT VALUES;";
const saveTable = vi.fn<(args: unknown) => null>();

function renderTable(environment: Connection["environment"]): void {
  const connection: Connection = {
    id: "c1",
    name: "Shop",
    engine: "postgres",
    environment,
    host: "localhost",
    database: "shop",
    aiAccess: "read",
    config: {
      endpoint: { kind: "server", host: "localhost", port: 5432, ssh: null },
      authMethod: "password",
      values: { database: "shop" },
      savedSecrets: [],
    },
    schema: [],
    status: "connected",
  };
  render(
    <TooltipProvider>
      <TableView
        connection={connection}
        table="public.orders"
        title="orders"
        active
        onConnect={vi.fn()}
        onRefreshConnection={vi.fn()}
        onPendingCountChange={vi.fn()}
      />
    </TooltipProvider>,
  );
}

async function addRow(): Promise<void> {
  const button = await screen.findByRole("button", { name: "Add Row" });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
  fireEvent.click(button);
}

describe("TableView", () => {
  beforeEach(() => {
    saveTable.mockReset().mockReturnValue(null);
    mockCommands({
      load_table: () => page,
      table_changes_sql: () => insertSql,
      save_table: saveTable,
    });
  });

  it("saves right away on a connection that is not production", async () => {
    renderTable("development");
    await addRow();

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(saveTable).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the SQL in Review SQL and saves from there", async () => {
    renderTable("development");
    await addRow();

    fireEvent.click(screen.getByRole("button", { name: "Review SQL" }));
    const dialog = within(await screen.findByRole("dialog"));
    await dialog.findByText(insertSql);
    expect(saveTable).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Save Changes" }));

    await waitFor(() => {
      expect(saveTable).toHaveBeenCalledOnce();
    });
  });

  it.each([
    ["Save", () => fireEvent.click(screen.getByRole("button", { name: "Save Changes" }))],
    ["the shortcut", () => fireEvent.keyDown(window, { key: "s", ctrlKey: true, metaKey: true })],
  ])("asks with the SQL first on production after %s", async (_name, trigger) => {
    renderTable("production");
    await addRow();

    trigger();
    const dialog = within(await screen.findByRole("dialog"));
    await dialog.findByText(insertSql);

    expect(dialog.getByText(/This is a production connection/)).toBeInTheDocument();
    expect(saveTable).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Save on Production" }));
    await waitFor(() => {
      expect(saveTable).toHaveBeenCalledOnce();
    });
  });

  it("keeps the changes when the database refuses them", async () => {
    saveTable.mockImplementation(() => {
      throw new Error("permission denied for table orders");
    });
    renderTable("production");
    await addRow();
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    const dialog = within(await screen.findByRole("dialog"));
    await dialog.findByText(insertSql);

    fireEvent.click(dialog.getByRole("button", { name: "Save on Production" }));

    expect(await dialog.findByText("permission denied for table orders")).toBeInTheDocument();
    fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel Changes" })).toBeEnabled();
    });
  });

  it("shows the SQL of a delete, which still needs the name of the table", async () => {
    const deleteSql = "DELETE FROM public.orders WHERE id = '7'::bigint;";
    const changesSql = vi.fn(() => deleteSql);
    mockCommands({
      load_table: () => page,
      table_changes_sql: changesSql,
      save_table: saveTable,
    });
    renderTable("production");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Add Row" })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete All Rows" }));
    const dialog = within(await screen.findByRole("dialog"));
    await dialog.findByText(deleteSql);

    expect(dialog.getByText(/This is a production connection/)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Delete Row" })).toBeDisabled();
    fireEvent.change(dialog.getByRole("textbox"), { target: { value: "orders" } });
    fireEvent.click(dialog.getByRole("button", { name: "Delete Row" }));
    await waitFor(() => {
      expect(saveTable).toHaveBeenCalledWith(
        expect.objectContaining({ changes: [{ kind: "delete", key: ["7"] }] }),
      );
    });
  });
});
