import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/ui/toast.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import type { Connection, SchemaNode } from "@/features/connections/types.ts";
import type {
  RelationSummary,
  SchemaObjects,
  SchemaStructure,
  TableStructure,
} from "@/features/structure/api.ts";
import type { StructureLocation } from "@/features/structure/structure-model.ts";
import { StructureView } from "@/features/structure/structure-view.tsx";
import type { AccessGrid } from "@/features/users/api.ts";
import { mockCommands } from "@/test/tauri.ts";

// The real one is an editor, which jsdom cannot show.
vi.mock("@/components/sql-editor/code-viewer.tsx", () => ({
  CodeViewer: ({ value }: { value: string }) => <pre>{value}</pre>,
}));

const schema: SchemaNode[] = [
  { id: "public", label: "public", kind: "schema" },
  { id: "audit", label: "audit", kind: "schema" },
];

function connection(values: Partial<Connection> = {}): Connection {
  return {
    id: "c1",
    name: "Shop Dev",
    engine: "postgres",
    host: "localhost",
    database: "shop",
    aiAccess: "read",
    config: {
      endpoint: { kind: "server", host: "localhost", port: 5432, ssh: null },
      authMethod: "password",
      values: {},
      savedSecrets: [],
    },
    schema,
    status: "connected",
    ...values,
  };
}

function relation(name: string, values: Partial<RelationSummary> = {}): RelationSummary {
  return {
    id: `public.${name}`,
    name,
    kind: "table",
    detail: null,
    rows: 12,
    dataBytes: 8192,
    indexBytes: 8192,
    comment: null,
    properties: [{ label: "Owner", value: "shop" }],
    canDrop: true,
    canTruncate: true,
    canAlter: true,
    ...values,
  };
}

const structure: SchemaStructure = {
  properties: [{ label: "Owner", value: "shop" }],
  relations: [
    relation("customers", { comment: "Everyone who signed up." }),
    relation("orders", { rows: 48_210 }),
    relation("revenue", { kind: "view", rows: null, canTruncate: false, canAlter: false }),
  ],
  support: {
    cascade: true,
    restartIdentity: true,
    comments: true,
    autoIncrement: true,
    alter: true,
    types: ["bigint", "text"],
  },
  canCreate: true,
};

const orders: TableStructure = {
  columns: [
    {
      name: "id",
      dataType: "bigint",
      nullable: false,
      default: null,
      extra: "identity always",
      comment: null,
      key: "primary",
      generated: false,
      values: null,
    },
    {
      name: "customer_id",
      dataType: "bigint",
      nullable: false,
      default: null,
      extra: null,
      comment: null,
      key: "foreign",
      generated: false,
      values: null,
    },
    {
      name: "note",
      dataType: "text",
      nullable: true,
      default: "''::text",
      extra: null,
      comment: "Shown on the invoice.",
      key: null,
      generated: false,
      values: null,
    },
  ],
  indexes: [
    {
      name: "orders_pkey",
      columns: ["id"],
      unique: true,
      primary: true,
      method: "btree",
      canDrop: true,
    },
  ],
  checks: [{ name: "orders_total_check", condition: "total >= 0", canDrop: true }],
  foreignKeys: [
    {
      name: "orders_customer_id_fkey",
      columns: ["customer_id"],
      references: "public.customers",
      referencedColumns: ["id"],
      onUpdate: "NO ACTION",
      onDelete: "CASCADE",
    },
  ],
};

const source = "CREATE FUNCTION log_price_change() ...";

const objects: SchemaObjects = {
  routines: [
    {
      id: "public.order_total(uuid)",
      name: "order_total",
      kind: "function",
      arguments: "id uuid",
      returns: "numeric",
      language: "sql",
      comment: "What the customer pays.",
      properties: [{ label: "Volatility", value: "Stable" }],
      source: "CREATE FUNCTION order_total(id uuid) ...",
    },
    {
      id: "public.log_price_change()",
      name: "log_price_change",
      kind: "function",
      arguments: "",
      returns: "trigger",
      language: "plpgsql",
      comment: null,
      properties: [],
      source: null,
    },
  ],
  triggers: [
    {
      id: "public.orders/log_it",
      name: "log_it",
      table: "public.orders",
      tableName: "orders",
      timing: "AFTER",
      events: ["INSERT", "UPDATE"],
      enabled: true,
      source: "CREATE TRIGGER log_it ...",
      function: { id: "public.log_price_change()", name: "log_price_change", source },
    },
  ],
  enums: [
    {
      name: "order_status",
      comment: null,
      values: ["pending", "paid"],
      usedBy: [{ table: "public.orders", tableName: "orders", column: "status" }],
    },
  ],
};

type Handlers = Parameters<typeof mockCommands>[0];

function renderView(
  location: StructureLocation,
  handlers: Handlers = {},
  shown = connection(),
): { onNavigate: ReturnType<typeof vi.fn>; onRefreshConnection: ReturnType<typeof vi.fn> } {
  mockCommands({
    load_schema_structure: () => structure,
    load_table_structure: () => orders,
    load_schema_objects: () => objects,
    ...handlers,
  });
  const onNavigate = vi.fn();
  const onRefreshConnection = vi.fn();
  render(
    <TooltipProvider>
      <Toaster>
        <StructureView
          connection={shown}
          location={location}
          onNavigate={onNavigate}
          onOpenTable={vi.fn()}
          onNewQuery={vi.fn()}
          onConnect={vi.fn()}
          onRefreshConnection={onRefreshConnection}
          onPendingCountChange={vi.fn()}
        />
      </Toaster>
    </TooltipProvider>,
  );
  return { onNavigate, onRefreshConnection };
}

const list: StructureLocation = {
  schemaId: "public",
  tableId: null,
  section: "relations",
  itemId: null,
};
const onOrders: StructureLocation = { ...list, tableId: "public.orders" };
const toList = { schemaId: "public", tableId: null };
const toOrders = { schemaId: "public", tableId: "public.orders" };

async function row(name: string): Promise<HTMLElement> {
  const cell = await screen.findByRole("button", { name });
  const found = cell.closest("tr");
  if (!found) {
    throw new Error(`no row for ${name}`);
  }
  return found;
}

describe("StructureView", () => {
  beforeEach(() => {
    // jsdom has neither, and the panels and scroll areas need both.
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

  it("lists the tables and views of the schema with their rows and sizes", async () => {
    renderView(list);

    const cells = within(await row("orders"));

    expect(cells.getByText("~48,210")).toBeInTheDocument();
    expect(cells.getAllByText("8.0 KB")).toHaveLength(2);
    expect(cells.getByText("16.0 KB")).toBeInTheDocument();
    expect(cells.getByText("shop")).toBeInTheDocument();
    expect(screen.getByText("2 tables")).toBeInTheDocument();
    expect(screen.getByText("1 view")).toBeInTheDocument();
  });

  it("shows the first schema when the tab names none", async () => {
    const load = vi.fn(() => structure);
    renderView({ ...list, schemaId: null }, { load_schema_structure: load });

    await row("orders");

    expect(load).toHaveBeenCalledWith({ id: "c1", schema: "public" });
  });

  it("opens the structure of a table from its name", async () => {
    const { onNavigate } = renderView(list);

    fireEvent.click(await screen.findByRole("button", { name: "orders" }));

    expect(onNavigate).toHaveBeenCalledWith(toOrders);
  });

  it("finds tables by the search text", async () => {
    renderView(list);
    await row("orders");

    fireEvent.change(screen.getByRole("textbox", { name: "Search tables and views" }), {
      target: { value: "cust" },
    });

    expect(screen.queryByRole("button", { name: "orders" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "customers" })).toBeInTheDocument();
  });

  it("offers nothing to change until something is selected", async () => {
    renderView(list);
    await row("orders");

    expect(screen.getByRole("button", { name: "Truncate" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Drop" })).toBeDisabled();
  });

  it("says what Truncate and Drop do to the selected table", async () => {
    renderView(list);
    await row("orders");

    fireEvent.click(screen.getByRole("checkbox", { name: "Select orders" }));

    expect(screen.getByRole("button", { name: "Truncate orders" })).toHaveAccessibleDescription(
      "Deletes all rows but keeps the table.",
    );
    expect(screen.getByRole("button", { name: "Drop orders" })).toHaveAccessibleDescription(
      "Deletes the table itself and all its rows.",
    );
  });

  it("does not truncate a selection that has a view in it", async () => {
    renderView(list);
    await row("orders");

    fireEvent.click(screen.getByRole("checkbox", { name: "Select all" }));

    expect(screen.getByRole("button", { name: "Truncate 3 Selected" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Drop 3 Selected" })).toBeEnabled();
  });

  it("shows the SQL of a drop and runs it once the name is typed", async () => {
    const sql = vi.fn(() => "DROP TABLE public.customers, public.orders;");
    const run = vi.fn(() => ({ columns: [], rows: [], truncated: false, rowsAffected: 0 }));
    const { onRefreshConnection } = renderView(list, { structure_change_sql: sql, run_query: run });
    await row("orders");
    fireEvent.click(screen.getByRole("checkbox", { name: "Select customers" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Select orders" }));

    fireEvent.click(screen.getByRole("button", { name: "Drop 2 Selected" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Drop 2 Tables" }));
    expect(await dialog.findByText("DROP TABLE public.customers, public.orders;")).toBeVisible();
    expect(dialog.getByRole("button", { name: "Drop Tables" })).toBeDisabled();
    fireEvent.change(dialog.getByRole("textbox"), { target: { value: "Shop Dev" } });
    fireEvent.click(dialog.getByRole("button", { name: "Drop Tables" }));

    await waitFor(() => {
      expect(onRefreshConnection).toHaveBeenCalledTimes(1);
    });
    expect(sql).toHaveBeenCalledWith({
      id: "c1",
      change: { kind: "drop", relations: ["public.customers", "public.orders"], cascade: false },
    });
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({ id: "c1", sql: "DROP TABLE public.customers, public.orders;" }),
    );
    expect(await screen.findByText("Dropped 2 Tables")).toBeInTheDocument();
  });

  it("asks for the SQL again with CASCADE when the box is ticked", async () => {
    renderView(list, {
      structure_change_sql: (args) =>
        JSON.stringify(args).includes('"cascade":true')
          ? "TRUNCATE TABLE public.orders CASCADE;"
          : "TRUNCATE TABLE public.orders;",
    });
    fireEvent.click(within(await row("orders")).getByRole("checkbox", { name: "Select orders" }));
    fireEvent.click(screen.getByRole("button", { name: "Truncate orders" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Truncate orders" }));
    await dialog.findByText("TRUNCATE TABLE public.orders;");

    fireEvent.click(dialog.getByRole("checkbox", { name: /CASCADE/ }));

    expect(await dialog.findByText("TRUNCATE TABLE public.orders CASCADE;")).toBeVisible();
  });

  it("shows the message of the database when a change fails and keeps the tables", async () => {
    renderView(list, {
      structure_change_sql: () => "DROP TABLE public.orders;",
      run_query: () => {
        throw new Error("cannot drop table orders because other objects depend on it");
      },
    });
    fireEvent.click(within(await row("orders")).getByRole("checkbox", { name: "Select orders" }));
    fireEvent.click(screen.getByRole("button", { name: "Drop orders" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Drop orders" }));
    await dialog.findByText("DROP TABLE public.orders;");
    fireEvent.change(dialog.getByRole("textbox"), { target: { value: "orders" } });

    fireEvent.click(dialog.getByRole("button", { name: "Drop Table" }));

    expect(
      await screen.findByText("cannot drop table orders because other objects depend on it"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "orders" })).toBeInTheDocument();
  });

  it("marks a schema the user may not change and disables its actions", async () => {
    const locked: SchemaStructure = {
      ...structure,
      relations: structure.relations.map((entry) => ({
        ...entry,
        canDrop: false,
        canTruncate: false,
        canAlter: false,
      })),
    };
    renderView(list, { load_schema_structure: () => locked });
    await row("orders");

    fireEvent.click(screen.getByRole("checkbox", { name: "Select orders" }));

    expect(screen.getByText("Read-Only")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Drop orders" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Truncate orders" })).toBeDisabled();
  });

  it("shows the columns, indexes and foreign keys of a table", async () => {
    renderView(onOrders);

    const columns = within(await screen.findByRole("table", { name: "Columns" }));

    expect(columns.getByText("identity always")).toBeInTheDocument();
    expect(columns.getByRole("cell", { name: "''::text" })).toBeInTheDocument();
    expect(columns.getByText("Shown on the invoice.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Indexes 1" }));
    expect(
      within(screen.getByRole("table", { name: "Indexes" })).getByText("Primary"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Foreign Keys 1" }));
    expect(
      within(screen.getByRole("table", { name: "Foreign keys" })).getByText("CASCADE"),
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Columns 3" })).toBeInTheDocument();
  });

  it("goes to the table a foreign key points to, and back to the list", async () => {
    const { onNavigate } = renderView(onOrders);
    fireEvent.click(await screen.findByRole("tab", { name: /Foreign Keys/ }));
    const keys = within(await screen.findByRole("table", { name: "Foreign keys" }));

    fireEvent.click(keys.getByRole("button", { name: "customers" }));
    fireEvent.click(screen.getByRole("button", { name: "public" }));

    expect(onNavigate.mock.calls).toEqual([
      [{ schemaId: "public", tableId: "public.customers" }],
      [toList],
    ]);
  });

  it("drops the selected columns of a table", async () => {
    const sql = vi.fn(() => 'ALTER TABLE public.orders DROP COLUMN "note";');
    renderView(onOrders, { structure_change_sql: sql });
    const columns = within(await screen.findByRole("table", { name: "Columns" }));

    fireEvent.click(columns.getByRole("checkbox", { name: "Select note" }));
    fireEvent.click(screen.getByRole("button", { name: "Drop Column" }));

    expect(await screen.findByRole("dialog", { name: "Drop note" })).toBeInTheDocument();
    await waitFor(() => {
      expect(sql).toHaveBeenCalledWith({
        id: "c1",
        change: { kind: "dropColumns", table: "public.orders", columns: ["note"], cascade: false },
      });
    });
  });

  it("keeps Drop Column in place, off until a column is selected", async () => {
    renderView(onOrders);
    const columns = within(await screen.findByRole("table", { name: "Columns" }));
    expect(screen.getByRole("button", { name: "Drop Column" })).toBeDisabled();

    fireEvent.click(columns.getByRole("checkbox", { name: "Select note" }));
    expect(screen.getByRole("button", { name: "Drop Column" })).toBeEnabled();
    fireEvent.click(columns.getByRole("checkbox", { name: "Select id" }));

    expect(screen.getByRole("button", { name: "Drop 2 Columns" })).toBeEnabled();
  });

  it("goes back to the list after dropping the table it is on", async () => {
    const { onNavigate } = renderView(onOrders, {
      structure_change_sql: () => "DROP TABLE public.orders;",
      run_query: () => ({ columns: [], rows: [], truncated: false, rowsAffected: 0 }),
    });
    await screen.findByRole("table", { name: "Columns" });
    fireEvent.click(screen.getByRole("button", { name: "Drop orders" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Drop orders" }));
    await dialog.findByText("DROP TABLE public.orders;");
    fireEvent.change(dialog.getByRole("textbox"), { target: { value: "orders" } });

    fireEvent.click(dialog.getByRole("button", { name: "Drop Table" }));

    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledWith(toList);
    });
  });

  it("warns that a change runs on a production connection", async () => {
    renderView(
      list,
      { structure_change_sql: () => "DROP TABLE public.orders;" },
      connection({ environment: "production" }),
    );
    fireEvent.click(within(await row("orders")).getByRole("checkbox", { name: "Select orders" }));

    fireEvent.click(screen.getByRole("button", { name: "Drop orders" }));

    expect(await screen.findByText(/This is a production connection/)).toBeInTheDocument();
  });

  it("asks to connect while the connection is closed", () => {
    renderView(list, {}, connection({ status: "disconnected" }));

    expect(screen.getByRole("button", { name: "Connect" })).toBeInTheDocument();
  });

  it("shows the message of the database when the structure cannot be loaded", async () => {
    renderView(list, {
      load_schema_structure: () => {
        throw new Error("permission denied for schema public");
      },
    });

    expect(await screen.findByText("permission denied for schema public")).toBeInTheDocument();
  });

  const done = { columns: [], rows: [], truncated: false, rowsAffected: 0 };

  it("creates a table and opens it", async () => {
    let relations = structure.relations;
    const sql = vi.fn(() => "CREATE TABLE public.invoices ();");
    const { onNavigate } = renderView(list, {
      load_schema_structure: () => ({ ...structure, relations }),
      structure_change_sql: sql,
      run_query: () => {
        relations = [...relations, relation("invoices", { id: 'public."invoices"' })];
        return done;
      },
    });
    await row("orders");

    fireEvent.click(screen.getByRole("button", { name: "New Table" }));
    const dialog = within(await screen.findByRole("dialog", { name: "New Table" }));
    expect(dialog.getByRole("button", { name: "Create Table" })).toBeDisabled();
    fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "invoices" } });
    fireEvent.click(dialog.getByRole("button", { name: "Add Column" }));
    fireEvent.change(dialog.getByLabelText("Name of column 2"), { target: { value: "total" } });
    fireEvent.change(dialog.getByLabelText("Type of total"), { target: { value: "numeric" } });
    await dialog.findByText("CREATE TABLE public.invoices ();");
    fireEvent.click(dialog.getByRole("button", { name: "Create Table" }));

    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledWith({
        schemaId: "public",
        tableId: 'public."invoices"',
      });
    });
    expect(sql).toHaveBeenLastCalledWith({
      id: "c1",
      change: {
        kind: "createTable",
        schema: "public",
        name: "invoices",
        comment: null,
        columns: [
          expect.objectContaining({ name: "id", nullable: false, autoIncrement: true }),
          expect.objectContaining({ name: "total", dataType: "numeric", nullable: true }),
        ],
        primaryKey: ["id"],
      },
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "New Table" })).not.toBeInTheDocument();
    });
  });

  it("edits a column from its menu, starting from what it is", async () => {
    const sql = vi.fn(() => "ALTER TABLE public.orders ...;");
    renderView(onOrders, { structure_change_sql: sql });
    const columns = within(await screen.findByRole("table", { name: "Columns" }));

    fireEvent.contextMenu(columns.getByText("note"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit Column" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Edit note" }));
    expect(dialog.getByLabelText("Type")).toHaveValue("text");
    expect(dialog.getByLabelText("Default")).toHaveValue("''::text");
    fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "remark" } });

    expect(await dialog.findByText("ALTER TABLE public.orders ...;")).toBeInTheDocument();
    expect(sql).toHaveBeenCalledWith({
      id: "c1",
      change: {
        kind: "editColumn",
        table: "public.orders",
        column: "note",
        to: {
          name: "remark",
          dataType: "text",
          nullable: true,
          default: "''::text",
          autoIncrement: false,
          comment: "Shown on the invoice.",
        },
      },
    });
  });

  it("keeps the form open with the message of the database when it fails", async () => {
    renderView(onOrders, {
      structure_change_sql: () => "ALTER TABLE public.orders ADD COLUMN ...;",
      run_query: () => {
        throw new Error('column "paid" contains null values');
      },
    });
    await screen.findByRole("table", { name: "Columns" });
    fireEvent.click(screen.getByRole("button", { name: "Add Column" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Add Column" }));
    fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "paid" } });
    fireEvent.change(dialog.getByLabelText("Type"), { target: { value: "boolean" } });
    await dialog.findByText("ALTER TABLE public.orders ADD COLUMN ...;");

    fireEvent.click(dialog.getByRole("button", { name: "Add Column" }));

    expect(await dialog.findByText('column "paid" contains null values')).toBeInTheDocument();
    expect(dialog.getByLabelText("Name")).toHaveValue("paid");
  });

  it("offers only a new name where the database cannot change a column", async () => {
    renderView(onOrders, {
      load_schema_structure: () => ({
        ...structure,
        support: { ...structure.support, alter: false },
      }),
    });
    const columns = within(await screen.findByRole("table", { name: "Columns" }));
    expect(screen.queryByRole("button", { name: "Add Foreign Key" })).not.toBeInTheDocument();

    fireEvent.contextMenu(columns.getByText("note"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit Column" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Edit note" }));

    expect(dialog.getByLabelText("Name")).toBeInTheDocument();
    expect(dialog.queryByLabelText("Type")).not.toBeInTheDocument();
  });

  it("drops an index from its menu", async () => {
    const sql = vi.fn(() => "ALTER TABLE public.orders DROP CONSTRAINT orders_pkey;");
    renderView(onOrders, { structure_change_sql: sql });
    fireEvent.click(await screen.findByRole("tab", { name: /Indexes/ }));
    const indexes = within(await screen.findByRole("table", { name: "Indexes" }));

    fireEvent.contextMenu(indexes.getByText("orders_pkey"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Drop Primary Key" }));

    expect(await screen.findByRole("dialog", { name: "Drop orders_pkey" })).toBeInTheDocument();
    await waitFor(() => {
      expect(sql).toHaveBeenCalledWith({
        id: "c1",
        change: { kind: "dropIndex", table: "public.orders", index: "orders_pkey", cascade: false },
      });
    });
  });

  it("can start the numbering again when it truncates", async () => {
    const sql = vi.fn(() => "TRUNCATE TABLE public.orders RESTART IDENTITY;");
    renderView(onOrders, { structure_change_sql: sql });
    await screen.findByRole("table", { name: "Columns" });
    fireEvent.click(screen.getByRole("button", { name: "Truncate orders" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Truncate orders" }));

    fireEvent.click(dialog.getByRole("checkbox", { name: /RESTART IDENTITY/ }));

    await waitFor(() => {
      expect(sql).toHaveBeenLastCalledWith({
        id: "c1",
        change: {
          kind: "truncate",
          tables: ["public.orders"],
          cascade: false,
          restartIdentity: true,
        },
      });
    });
  });

  it("does not open the form again when the refresh after it reloads the tab", async () => {
    mockCommands({
      load_schema_structure: () => structure,
      load_table_structure: () => orders,
      load_schema_objects: () => objects,
      structure_change_sql: () => "ALTER TABLE public.orders RENAME TO sales;",
      run_query: () => done,
    });
    function Tab(): React.JSX.Element {
      const [status, setStatus] = useState<Connection["status"]>("connected");
      return (
        <StructureView
          connection={connection({ status })}
          location={onOrders}
          onNavigate={vi.fn()}
          onOpenTable={vi.fn()}
          onNewQuery={vi.fn()}
          onConnect={vi.fn()}
          onPendingCountChange={vi.fn()}
          onRefreshConnection={() => {
            setStatus("connecting");
            setTimeout(() => {
              setStatus("connected");
            }, 5);
          }}
        />
      );
    }
    render(
      <TooltipProvider>
        <Toaster>
          <Tab />
        </Toaster>
      </TooltipProvider>,
    );
    await screen.findByRole("table", { name: "Columns" });
    fireEvent.click(screen.getByRole("button", { name: "Edit Table" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Edit orders" }));
    fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "sales" } });
    await dialog.findByText("ALTER TABLE public.orders RENAME TO sales;");

    fireEvent.click(dialog.getByRole("button", { name: "Save Table" }));

    await screen.findByLabelText("Connecting");
    await screen.findByRole("table", { name: "Columns" });
    expect(screen.queryByRole("dialog", { name: "Edit orders" })).not.toBeInTheDocument();
  });

  it("adds a check and drops one", async () => {
    const sql = vi.fn(() => "ALTER TABLE public.orders ...;");
    renderView(onOrders, { structure_change_sql: sql });
    fireEvent.click(await screen.findByRole("tab", { name: /Checks/ }));
    const checks = within(await screen.findByRole("table", { name: "Checks" }));
    expect(checks.getByRole("cell", { name: "total >= 0" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add Check" }));
    const form = within(await screen.findByRole("dialog", { name: "Add Check" }));
    fireEvent.change(form.getByLabelText("Condition"), { target: { value: "note <> ''" } });
    await form.findByText("ALTER TABLE public.orders ...;");
    fireEvent.click(form.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    fireEvent.contextMenu(checks.getByText("orders_total_check"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Drop Check" }));
    await screen.findByRole("dialog", { name: "Drop orders_total_check" });

    await waitFor(() => {
      expect(sql.mock.calls).toEqual([
        [
          {
            id: "c1",
            change: {
              kind: "addCheck",
              table: "public.orders",
              name: null,
              condition: "note <> ''",
            },
          },
        ],
        [
          {
            id: "c1",
            change: { kind: "dropCheck", table: "public.orders", name: "orders_total_check" },
          },
        ],
      ]);
    });
  });

  it("counts the rows of a table exactly when its estimate is clicked", async () => {
    const count = vi.fn(() => 48_213);
    renderView(list, { count_rows: count });
    const cells = within(await row("orders"));

    fireEvent.click(cells.getByRole("button", { name: "Count the Rows of orders" }));

    expect(await cells.findByText("48,213")).toBeInTheDocument();
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({ id: "c1", table: "public.orders", filter: "" }),
    );
  });

  it("counts the rows by itself in Information, and again after a reload", async () => {
    let rows = 48_213;
    const count = vi.fn(() => rows);
    renderView(onOrders, { count_rows: count });
    await screen.findByRole("table", { name: "Columns" });
    expect(count).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("tab", { name: "Information" }));
    const information = within(screen.getByRole("table", { name: "Information" }));
    expect(await information.findByText("48,213")).toBeInTheDocument();
    rows = 48_214;
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));

    expect(await information.findByText("48,214")).toBeInTheDocument();
    expect(count).toHaveBeenCalledTimes(2);
  });

  it("does not start a count in Information again after it failed", async () => {
    const count = vi.fn(() => {
      throw new Error("permission denied for table orders");
    });
    renderView(onOrders, { count_rows: count });

    fireEvent.click(await screen.findByRole("tab", { name: "Information" }));
    await screen.findByText("permission denied for table orders");

    expect(count).toHaveBeenCalledTimes(1);
  });

  it("names the function in the toast instead of its source", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(() => Promise.resolve()) } });
    renderView({ ...list, section: "functions" });

    fireEvent.click(await screen.findByRole("button", { name: "Copy Source" }));

    expect(await screen.findByText("Copied the source of order_total")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("shows what a function is and says when its source is hidden", async () => {
    const { onNavigate } = renderView({
      ...list,
      section: "functions",
      itemId: "public.log_price_change()",
    });

    const shown = within(await screen.findByRole("article", { name: "log_price_change" }));
    expect(shown.getByText("plpgsql")).toBeInTheDocument();
    expect(shown.getByText("No Source")).toBeInTheDocument();
    expect(shown.getByRole("button", { name: "Copy Source" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /order_total/ }));

    expect(onNavigate).toHaveBeenCalledWith({
      schemaId: "public",
      tableId: null,
      itemId: "public.order_total(uuid)",
    });
  });

  it("finds a function by its source", async () => {
    renderView({ ...list, section: "functions" });
    await screen.findByRole("button", { name: /log_price_change/ });

    fireEvent.change(screen.getByRole("textbox", { name: "Search functions and source" }), {
      target: { value: "id uuid" },
    });

    expect(screen.queryByRole("button", { name: /log_price_change/ })).not.toBeInTheDocument();
    expect(screen.getByRole("article", { name: "order_total" })).toBeInTheDocument();
  });

  it("shows when a trigger runs and leads to its table and its function", async () => {
    const { onNavigate } = renderView({ ...list, section: "triggers" });
    const shown = within(await screen.findByRole("article", { name: "log_it" }));

    expect(shown.getByText("AFTER INSERT OR UPDATE")).toBeInTheDocument();
    fireEvent.click(shown.getByRole("button", { name: "orders" }));
    fireEvent.click(shown.getByRole("button", { name: "log_price_change" }));

    expect(onNavigate.mock.calls).toEqual([
      [{ schemaId: "public", tableId: "public.orders" }],
      [
        {
          schemaId: "public",
          tableId: null,
          section: "functions",
          itemId: "public.log_price_change()",
        },
      ],
    ]);
  });

  it("lists the values of the enum types and the columns that use them", async () => {
    renderView({ ...list, section: "types" });

    const types = within(await screen.findByRole("table", { name: "Types" }));

    expect(types.getByText("pending")).toBeInTheDocument();
    expect(types.getByRole("button", { name: "orders.status" })).toBeInTheDocument();
  });

  it("lists the values a column can take next to its type", async () => {
    const [id] = orders.columns;
    renderView(onOrders, {
      load_table_structure: () => ({
        ...orders,
        columns: [
          { ...id, name: "status", dataType: "enum('new','done')", values: ["new", "done"] },
        ],
      }),
    });
    const columns = within(await screen.findByRole("table", { name: "Columns" }));

    fireEvent.click(columns.getByRole("button", { name: "Values of status" }));

    expect(columns.getByText("enum")).toBeInTheDocument();
    expect(await screen.findByText("done")).toBeInTheDocument();
  });

  it("hides the sections an engine has nothing for", async () => {
    renderView(list, {
      load_schema_objects: () => ({ routines: null, triggers: [], enums: null }),
    });

    await screen.findByRole("tab", { name: "Triggers 0" });

    expect(screen.queryByRole("tab", { name: /Functions/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Types/ })).not.toBeInTheDocument();
  });

  it.each([
    ["relations", false],
    ["triggers", true],
  ] as const)("shows in %s that the functions cannot be read: %s", async (section, shown) => {
    renderView(
      { ...list, section },
      {
        load_schema_objects: () => {
          throw new Error("permission denied for table pg_proc");
        },
      },
    );
    await screen.findByRole("tab", { name: "Tables and Views 3" });
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.queryAllByText("permission denied for table pg_proc")).toHaveLength(
      shown ? 1 : 0,
    );
  });

  it("stays in the section of the table after a change there", async () => {
    renderView(onOrders, { structure_change_sql: () => "DROP;", run_query: () => done });
    fireEvent.click(await screen.findByRole("tab", { name: /Checks/ }));
    fireEvent.contextMenu(screen.getByText("orders_total_check"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Drop Check" }));
    const dialog = within(await screen.findByRole("dialog", { name: /Drop orders_total_check/ }));
    await dialog.findByText("DROP;");
    fireEvent.change(dialog.getByRole("textbox"), { target: { value: "orders_total_check" } });

    fireEvent.click(dialog.getByRole("button", { name: "Drop Check" }));

    await screen.findByText("Dropped orders_total_check");
    expect(screen.getByRole("tab", { name: /Checks/ })).toHaveAttribute("aria-selected", "true");
  });

  it("shows what every user may do with a table, and only where the engine has users", async () => {
    const access: AccessGrid = {
      privileges: [{ name: "SELECT", hint: "Read rows" }],
      gate: "public",
      rows: [
        {
          user: "app",
          current: false,
          target: { kind: "table", table: "public.orders" },
          name: "app",
          detail: null,
          gated: false,
          cells: [
            { privilege: "SELECT", granted: true, grantable: false, via: [], canChange: true },
          ],
        },
      ],
    };
    const load = vi.fn(() => access);
    renderView(onOrders, { load_table_access: load });

    fireEvent.click(await screen.findByRole("tab", { name: "Permissions" }));

    expect(await screen.findByRole("checkbox", { name: "Select for app" })).toBeChecked();
    expect(load).toHaveBeenCalledExactlyOnceWith({ id: "c1", table: "public.orders" });
  });

  it("has no permissions for an engine without users", async () => {
    renderView(onOrders, {}, connection({ engine: "sqlite" }));

    expect(await screen.findByRole("tab", { name: "Information" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Permissions" })).not.toBeInTheDocument();
  });
});
