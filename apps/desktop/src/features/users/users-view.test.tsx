import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/ui/toast.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import type { Connection } from "@/features/connections/types.ts";
import type { AccessCell, AccessGrid, DatabaseUser, UserList } from "@/features/users/api.ts";
import { UsersView } from "@/features/users/users-view.tsx";
import { mockCommands } from "@/test/tauri.ts";

const connection: Connection = {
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
  schema: [{ id: "public", label: "public", kind: "schema" }],
  status: "connected",
};

function user(name: string, values: Partial<DatabaseUser> = {}): DatabaseUser {
  return {
    id: name,
    name,
    host: null,
    role: false,
    current: false,
    system: false,
    superuser: false,
    canLogIn: true,
    createDatabases: false,
    createUsers: false,
    expires: null,
    connectionLimit: null,
    properties: [],
    memberOf: [],
    canEdit: true,
    canDrop: true,
    canGrant: true,
    ...values,
  };
}

const list: UserList = {
  canCreate: true,
  support: { hosts: false, expiry: true, superuser: true, release: true },
  users: [
    user("app"),
    user("pg_monitor", { system: true, role: true, canLogIn: false }),
    user("readonly", { role: true, canLogIn: false }),
    user("shop", { current: true, superuser: true, canDrop: false }),
  ],
};

function cell(privilege: string, values: Partial<AccessCell> = {}): AccessCell {
  return { privilege, granted: false, grantable: false, via: [], canChange: true, ...values };
}

const grid: AccessGrid = {
  privileges: [
    { name: "SELECT", hint: "Read rows" },
    { name: "USAGE", hint: "Reach what is in the schema" },
  ],
  gate: "public",
  rows: [
    {
      user: "app",
      current: false,
      target: { kind: "schema", schema: "public" },
      name: "public",
      detail: "Schema",
      gated: false,
      cells: [cell("USAGE")],
    },
    ...["customers", "orders", "secrets"].map((table) => ({
      user: "app",
      current: false,
      target: { kind: "table", table: `public.${table}` } as const,
      name: table,
      detail: null,
      gated: true,
      cells: [cell("SELECT", table === "customers" ? { via: ["readonly"] } : {})],
    })),
  ],
};

type Handlers = Parameters<typeof mockCommands>[0];

function View({
  onPending,
  start,
}: {
  onPending: (count: number) => void;
  start: string | null;
}): React.JSX.Element {
  const [userId, setUserId] = useState(start);
  return (
    <UsersView
      connection={connection}
      userId={userId}
      onNavigate={setUserId}
      onConnect={vi.fn()}
      onPendingCountChange={onPending}
    />
  );
}

function renderView(handlers: Handlers = {}, start: string | null = null) {
  mockCommands({
    load_users: () => list,
    load_user_access: () => grid,
    structure_change_sql: () => "SOME SQL;",
    run_query: () => ({ columns: [], rows: [], rowsAffected: 0, elapsedMs: 1, truncated: false }),
    ...handlers,
  });
  const onPending = vi.fn();
  render(
    <TooltipProvider>
      <Toaster>
        <View onPending={onPending} start={start} />
      </Toaster>
    </TooltipProvider>,
  );
  return { onPending };
}

function box(name: string): HTMLElement {
  return screen.getByRole("checkbox", { name });
}

describe("UsersView", () => {
  beforeEach(() => {
    Element.prototype.getAnimations = () => [];
  });

  it("lists the users and roles without the ones of the server", async () => {
    renderView();

    expect(await screen.findByRole("button", { name: "app" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "readonly" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "pg_monitor" })).not.toBeInTheDocument();
    expect(screen.getByText("This Connection")).toBeInTheDocument();
  });

  it("says why the users cannot be listed", async () => {
    renderView({
      load_users: () => {
        throw new Error("this database user may not see the users");
      },
    });

    expect(await screen.findByText("Could Not Load the Users")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New User" })).toBeDisabled();
  });

  it("creates a user with a generated password that the SQL does not show", async () => {
    const sql = vi.fn(() => "CREATE ROLE \"api\" PASSWORD '********';");
    const runWithPassword = vi.fn();
    renderView({ structure_change_sql: sql, run_password_change: runWithPassword });
    fireEvent.click(await screen.findByRole("button", { name: "New User" }));
    const dialog = within(await screen.findByRole("dialog", { name: "New User" }));

    fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "api" } });
    fireEvent.click(dialog.getByRole("button", { name: "Generate" }));
    const password = dialog.getByLabelText<HTMLInputElement>("Password");
    expect(password.type).toBe("text");
    expect(password.value).toHaveLength(24);
    await dialog.findByText(/CREATE ROLE/);
    fireEvent.click(dialog.getByRole("button", { name: "Create User" }));

    await waitFor(() => {
      expect(runWithPassword).toHaveBeenCalledOnce();
    });
    expect(runWithPassword.mock.lastCall?.[0]).toMatchObject({
      sql: "CREATE ROLE \"api\" PASSWORD '********';",
      change: {
        kind: "access",
        change: { kind: "createUser", user: { name: "api", password: password.value } },
      },
    });
  });

  it("asks for the name to drop a user, and offers to hand over what it owns", async () => {
    const sql = vi.fn(() => "DROP ROLE app;");
    const run = vi.fn();
    renderView({ structure_change_sql: sql, run_query: run }, "app");
    fireEvent.click(await screen.findByRole("button", { name: "Drop app" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Drop app" }));

    fireEvent.click(dialog.getByRole("checkbox", { name: /hand what it owns/ }));
    await waitFor(() => {
      expect(sql).toHaveBeenLastCalledWith({
        id: "c1",
        change: { kind: "access", change: { kind: "dropUser", user: "app", release: true } },
      });
    });
    await dialog.findByText(/DROP ROLE/);
    fireEvent.change(dialog.getByRole("textbox"), { target: { value: "app" } });
    fireEvent.click(dialog.getByRole("button", { name: "Drop User" }));

    await waitFor(() => {
      expect(run).toHaveBeenCalledWith(expect.objectContaining({ sql: "DROP ROLE app;" }));
    });
    expect(await screen.findByRole("button", { name: "readonly" })).toBeInTheDocument();
  });

  it("does not let you drop the user of the connection", async () => {
    renderView({}, "shop");

    expect(await screen.findByRole("button", { name: "Drop shop" })).toBeDisabled();
  });

  it("collects ticks, lets the user into the schema and runs the SQL it shows", async () => {
    const sql = vi.fn(() => "GRANT SELECT ON public.orders TO app;");
    const run = vi.fn();
    const { onPending } = renderView({ structure_change_sql: sql, run_query: run }, "app");

    fireEvent.click(await screen.findByRole("checkbox", { name: "Select for orders" }));
    expect(onPending).toHaveBeenLastCalledWith(1);
    expect(run).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Review Changes" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Change Permissions" }));
    expect(dialog.getByRole("checkbox", { name: /into the schema public/ })).toBeChecked();
    await dialog.findByText(/GRANT/);
    fireEvent.click(dialog.getByRole("button", { name: "Change Permissions" }));

    await waitFor(() => {
      expect(run).toHaveBeenCalledWith(
        expect.objectContaining({ sql: "GRANT SELECT ON public.orders TO app;" }),
      );
    });
    expect(sql).toHaveBeenLastCalledWith({
      id: "c1",
      change: {
        kind: "access",
        change: {
          kind: "setGrants",
          openGate: true,
          changes: [
            {
              user: "app",
              target: { kind: "table", table: "public.orders" },
              privileges: ["SELECT"],
              grant: true,
            },
          ],
        },
      },
    });
    await waitFor(() => {
      expect(onPending).toHaveBeenLastCalledWith(0);
    });
  });

  it("does not let you change a permission that comes from a role, and says which", async () => {
    renderView({}, "app");

    const inherited = await screen.findByRole("checkbox", { name: "Select for customers" });

    expect(inherited).toBeChecked();
    expect(inherited).toHaveAttribute("aria-disabled", "true");
    expect(inherited).toHaveAccessibleDescription("Via readonly");
  });

  it("ticks every table that matches the search and leaves the inherited ones alone", async () => {
    const { onPending } = renderView({}, "app");

    fireEvent.click(await screen.findByRole("checkbox", { name: "Select for All Tables" }));

    expect(box("Select for orders")).toBeChecked();
    expect(box("Select for secrets")).toBeChecked();
    expect(onPending).toHaveBeenLastCalledWith(2);
  });

  it("ticks everything in a row, or in the whole grid, and cancels it", async () => {
    const { onPending } = renderView({}, "app");

    fireEvent.click(await screen.findByRole("checkbox", { name: "All for public" }));
    expect(box("Usage for public")).toBeChecked();
    expect(onPending).toHaveBeenLastCalledWith(1);
    fireEvent.click(box("All Permissions"));
    expect(box("Select for orders")).toBeChecked();
    expect(box("All Permissions")).toBeChecked();
    expect(onPending).toHaveBeenLastCalledWith(3);

    fireEvent.click(screen.getByRole("button", { name: "Cancel Changes" }));
    expect(box("Usage for public")).not.toBeChecked();
    expect(onPending).toHaveBeenLastCalledWith(0);
  });

  it("does not reach every database of the server with one click", async () => {
    const server: AccessGrid = {
      ...grid,
      rows: [
        {
          user: "app",
          current: false,
          target: { kind: "server" },
          name: "Every Database",
          detail: null,
          gated: false,
          cells: [cell("SELECT")],
        },
        ...grid.rows,
      ],
    };
    renderView({ load_user_access: () => server }, "app");

    fireEvent.click(await screen.findByRole("checkbox", { name: "All Permissions" }));

    expect(box("Select for orders")).toBeChecked();
    expect(box("Select for Every Database")).not.toBeChecked();
  });

  it("picks the day a password expires, and takes it away again", async () => {
    const sql = vi.fn(() => "ALTER ROLE app;");
    renderView(
      {
        load_users: () => ({
          ...list,
          users: [user("app", { expires: "2027-06-30 00:00:00+00" })],
        }),
        structure_change_sql: sql,
      },
      "app",
    );
    fireEvent.click(await screen.findByRole("button", { name: "Edit app" }));

    fireEvent.click(await screen.findByLabelText("Password Expires"));
    fireEvent.click(await screen.findByRole("button", { name: /June 15th, 2027/ }));
    expect(screen.getByLabelText("Password Expires")).toHaveTextContent("Jun 15, 2027");
    await waitFor(() => {
      expect(JSON.stringify(sql.mock.lastCall)).toContain('"expires":"2027-06-15"');
    });

    fireEvent.click(screen.getByLabelText("Password Expires"));
    fireEvent.click(await screen.findByRole("button", { name: "No Expiration" }));
    expect(screen.getByLabelText("Password Expires")).toHaveTextContent("No Expiration");
  });

  it("keeps the ticks while the connection is refreshed", async () => {
    mockCommands({ load_users: () => list, load_user_access: () => grid });
    const view = (status: Connection["status"]): React.JSX.Element => (
      <TooltipProvider>
        <UsersView
          connection={{ ...connection, status }}
          userId="app"
          onNavigate={vi.fn()}
          onConnect={vi.fn()}
          onPendingCountChange={vi.fn()}
        />
      </TooltipProvider>
    );
    const { rerender } = render(view("connected"));
    fireEvent.click(await screen.findByRole("checkbox", { name: "Select for orders" }));

    rerender(view("connecting"));
    rerender(view("connected"));

    expect(await screen.findByRole("checkbox", { name: "Select for orders" })).toBeChecked();
  });

  it("keeps the ticks while another section is open", async () => {
    renderView({}, "app");
    fireEvent.click(await screen.findByRole("checkbox", { name: "Select for orders" }));

    fireEvent.click(screen.getByRole("tab", { name: "Settings" }));
    fireEvent.click(screen.getByRole("tab", { name: "Permissions" }));

    expect(await screen.findByRole("checkbox", { name: "Select for orders" })).toBeChecked();
  });

  it("gives a role", async () => {
    const sql = vi.fn(() => "GRANT readonly TO app;");
    const run = vi.fn();
    renderView({ structure_change_sql: sql, run_query: run }, "app");
    fireEvent.click(await screen.findByRole("tab", { name: /Member Of/ }));

    fireEvent.click(screen.getByRole("checkbox", { name: "Member of readonly" }));
    fireEvent.click(screen.getByRole("button", { name: "Review Changes" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Change Roles" }));
    await dialog.findByText(/GRANT/);
    fireEvent.click(dialog.getByRole("button", { name: "Change Roles" }));

    await waitFor(() => {
      expect(run).toHaveBeenCalledWith(expect.objectContaining({ sql: "GRANT readonly TO app;" }));
    });
    expect(sql).toHaveBeenLastCalledWith({
      id: "c1",
      change: {
        kind: "access",
        change: { kind: "setRoles", user: "app", grant: ["readonly"], revoke: [] },
      },
    });
  });
});
