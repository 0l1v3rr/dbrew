import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { EngineInfo } from "@/bindings.gen.ts";
import { Toaster } from "@/components/ui/toast.tsx";
import { engines } from "@/engines.gen.ts";
import type { ConnectionInput } from "@/features/connections/api.ts";
import { toConnection } from "@/features/connections/to-connection.ts";
import type { ConnectionDialogRequest } from "@/features/connections/types.ts";
import { ConnectionDialog } from "@/features/connection-dialog/connection-dialog.tsx";
import { mockCommands } from "@/test/tauri.ts";

const warehouse: EngineInfo = {
  id: "mysql",
  label: "Warehouse",
  endpoint: { kind: "server", defaultPort: 443 },
  fields: [
    {
      key: "readOnly",
      label: "Read Only",
      kind: { type: "toggle", default: true },
      required: false,
      placeholder: null,
      hint: "Refuse writes.",
    },
  ],
  authMethods: [
    { id: "token", label: "Token", fields: [] },
    { id: "sso", label: "Browser", fields: [] },
  ],
  createsDatabases: false,
  managesUsers: false,
  language: "sql",
  comingSoon: false,
};

const projects = [{ id: "shop", name: "Shop", url: null, icon: null }];

const shop: ConnectionInput = {
  projectId: null,
  name: "Shop",
  engine: "postgres",
  environment: null,
  aiAccess: "read",
  config: {
    endpoint: { kind: "server", host: "db.shop.internal", port: 5432, ssh: null },
    authMethod: "password",
    values: { database: "shop", user: "app" },
    savedSecrets: ["password"],
  },
};

const passed = { status: "passed", test: { server: "PostgreSQL 18.1", elapsedMs: 12 } };

function renderDialog(
  request: ConnectionDialogRequest,
  onSave = vi.fn(() => Promise.resolve()),
  onClose = vi.fn(),
  available: EngineInfo[] = engines,
): void {
  render(
    <Toaster>
      <ConnectionDialog
        request={request}
        engines={available}
        projects={projects}
        onSave={onSave}
        onClose={onClose}
      />
    </Toaster>,
  );
}

function type(label: RegExp | string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("ConnectionDialog", () => {
  it("moves to the settings of the chosen engine", async () => {
    renderDialog({ kind: "new" });

    fireEvent.click(await screen.findByRole("radio", { name: "PostgreSQL" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByRole("heading", { name: "New PostgreSQL Connection" })).toBeInTheDocument();
    expect(screen.getByLabelText("Port")).toHaveValue("5432");
  });

  it("shows engines that are coming soon without letting you choose them", async () => {
    renderDialog({ kind: "new" }, undefined, undefined, [{ ...warehouse, comingSoon: true }]);

    const engine = await screen.findByRole("radio", { name: "Warehouse" });
    fireEvent.click(engine);

    expect(engine).toHaveAttribute("aria-disabled", "true");
    expect(engine).toHaveTextContent("Coming Soon");
    expect(engine).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("keeps Next disabled until an engine is chosen", async () => {
    renderDialog({ kind: "new" });

    expect(await screen.findByRole("button", { name: "Next" })).toBeDisabled();
  });

  it("saves the connection with its password and project", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    const onClose = vi.fn();
    renderDialog({ kind: "new", engine: "postgres", projectId: "shop" }, onSave, onClose);
    type("Host", "db.shop.internal");
    type("Database", "shop");
    type("Password", "hunter2");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(onSave).toHaveBeenCalledWith(
      {
        projectId: "shop",
        name: null,
        engine: "postgres",
        environment: null,
        aiAccess: "read",
        config: {
          endpoint: { kind: "server", host: "db.shop.internal", port: 5432, ssh: null },
          authMethod: "password",
          values: { database: "shop", user: "postgres" },
          savedSecrets: ["password"],
        },
      },
      { password: "hunter2" },
    );
  });

  it("shows the fields the engine declares", () => {
    renderDialog({ kind: "new", engine: "redis" });

    expect(screen.getByLabelText("Database")).toHaveValue("0");
    expect(screen.getByRole("switch", { name: "TLS" })).not.toBeChecked();
    expect(screen.getByRole("switch", { name: "Verify Certificate" })).toBeChecked();
    expect(screen.getByText("Only for ACL users (Redis 6 and later).")).toBeInTheDocument();
  });

  it("shows the error of a declared field under it", async () => {
    renderDialog({ kind: "new", engine: "redis" });
    type("Database", "-1");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Use 0 or more.")).toBeInTheDocument();
  });

  it("offers a method choice only when the engine has several", () => {
    renderDialog({ kind: "new", engine: "mysql" }, undefined, undefined, [warehouse]);

    expect(screen.getByLabelText("Method")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Read Only" })).toBeChecked();
  });

  it("does not show a method choice for a single method", () => {
    renderDialog({ kind: "new", engine: "postgres" });

    expect(screen.queryByLabelText("Method")).not.toBeInTheDocument();
  });

  it("shows field errors and does not save an invalid connection", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    renderDialog({ kind: "new", engine: "postgres" }, onSave);
    type("Host", "");
    type("Port", "99999");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Host is required.")).toBeInTheDocument();
    expect(screen.getByText("Use 1 to 65535.")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("opens the SSH tab when only the tunnel is invalid", async () => {
    renderDialog({ kind: "new", engine: "postgres" });
    fireEvent.click(screen.getByRole("tab", { name: /SSH/ }));
    fireEvent.click(screen.getByRole("switch", { name: "Connect Through SSH" }));
    fireEvent.click(screen.getByRole("tab", { name: /Main/ }));

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("SSH host is required.")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /SSH/ })).toHaveAttribute("aria-selected", "true");
  });

  it("says that the host is seen from the SSH server once a tunnel is on", () => {
    renderDialog({ kind: "new", engine: "postgres" });
    expect(screen.queryByText(/As the SSH server sees it/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /SSH/ }));
    fireEvent.click(screen.getByRole("switch", { name: "Connect Through SSH" }));
    fireEvent.click(screen.getByRole("tab", { name: /Main/ }));

    expect(screen.getByText(/As the SSH server sees it/)).toBeInTheDocument();
  });

  it("shows the backend error when saving fails", async () => {
    const onSave = vi.fn(() => Promise.reject(new Error("database is locked")));
    renderDialog({ kind: "new", engine: "sqlite" }, onSave);
    type("File Path", "/data/blog.sqlite");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("database is locked")).toBeInTheDocument();
  });

  it("does not offer SSH for file engines", () => {
    renderDialog({ kind: "new", engine: "sqlite" });

    expect(screen.queryByRole("tab", { name: /SSH/ })).not.toBeInTheDocument();
  });

  it("edits a saved connection without asking for the engine again", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    const connection = toConnection({
      id: "c1",
      projectId: null,
      name: "Shop",
      engine: "postgres",
      environment: null,
      aiAccess: "read",
      config: {
        endpoint: { kind: "server", host: "db.shop.internal", port: 5432, ssh: null },
        authMethod: "password",
        values: { database: "shop", user: "readonly" },
        savedSecrets: ["password"],
      },
    });
    renderDialog({ kind: "edit", connection, projectId: null }, onSave);
    type("Port", "6432");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        {
          projectId: null,
          name: "Shop",
          engine: "postgres",
          environment: null,
          aiAccess: "read",
          config: {
            ...connection.config,
            endpoint: { kind: "server", host: "db.shop.internal", port: 6432, ssh: null },
          },
        },
        {},
      );
    });
    expect(screen.getByRole("heading", { name: "Edit Shop" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
    expect(screen.getByText("Leave empty to keep the saved one.")).toBeInTheDocument();
  });

  it("starts from what an AI client filled in", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    renderDialog(
      {
        kind: "new",
        engine: "postgres",
        proposal: {
          id: 1,
          client: "claude-code",
          connection: toConnection({ ...shop, id: "" }),
          projectId: "shop",
          changes: [],
        },
      },
      onSave,
    );
    type("Password", "hunter2");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByText("claude-code filled in this connection")).toBeInTheDocument();
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({ ...shop, projectId: "shop" }, { password: "hunter2" });
    });
  });

  it("shows what an AI client wants to change and saves it", async () => {
    const onSave = vi.fn(() => Promise.resolve());
    const changed: ConnectionInput = { ...shop, name: "Shop Dev" };
    renderDialog(
      {
        kind: "edit",
        connection: toConnection({ ...shop, id: "c1" }),
        projectId: null,
        proposal: {
          id: 1,
          client: null,
          connection: toConnection({ ...changed, id: "c1" }),
          projectId: null,
          changes: [{ label: "Name", before: "Shop", after: "Shop Dev" }],
        },
      },
      onSave,
    );

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("heading", { name: "Edit Shop" })).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("Name: Shop Shop Dev");
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(changed, {});
    });
  });

  it("reports the server after a successful connection test", async () => {
    const testConnection = vi.fn(() => passed);
    mockCommands({ test_connection: testConnection });
    renderDialog({ kind: "new", engine: "postgres" });
    type("Password", "hunter2");

    fireEvent.click(screen.getByRole("button", { name: "Test Connection" }));

    expect(await screen.findByText("Connected to PostgreSQL 18.1 in 12 ms")).toBeInTheDocument();
    expect(testConnection).toHaveBeenCalledWith(
      expect.objectContaining({ id: null, secrets: { password: "hunter2" } }),
    );
  });

  it("shows the message of the database when the connection test fails", async () => {
    mockCommands({
      test_connection: () => Promise.reject(new Error('database "shop" does not exist')),
    });
    renderDialog({ kind: "new", engine: "postgres" });

    fireEvent.click(screen.getByRole("button", { name: "Test Connection" }));

    expect(await screen.findByText('database "shop" does not exist')).toBeInTheDocument();
    expect(screen.getAllByText("Could not connect")).toHaveLength(2);
  });

  it("asks for the secrets the backend needs before testing", async () => {
    const fields = [{ key: "ssh-password", label: "SSH Password", kind: { type: "secret" } }];
    const testConnection = vi
      .fn()
      .mockReturnValueOnce({ status: "secretsNeeded", fields })
      .mockReturnValue(passed);
    mockCommands({ test_connection: testConnection });
    renderDialog({ kind: "new", engine: "postgres" });
    type("Password", "hunter2");
    fireEvent.click(screen.getByRole("button", { name: "Test Connection" }));
    const prompt = within(await screen.findByRole("dialog", { name: "Test Connection" }));

    fireEvent.change(prompt.getByLabelText("SSH Password"), { target: { value: "typed" } });
    fireEvent.click(prompt.getByRole("button", { name: "Test Connection" }));

    await waitFor(() => {
      expect(testConnection).toHaveBeenLastCalledWith(
        expect.objectContaining({
          secrets: { password: "hunter2", "ssh-password": "typed" },
          ask: false,
        }),
      );
    });
  });

  it("tests again with the SSH server key the user trusted", async () => {
    const hostKey = { host: "bastion", port: 22, fingerprint: "SHA256:abc", changed: false };
    const testConnection = vi
      .fn()
      .mockReturnValueOnce({ status: "hostKeyNeeded", hostKey })
      .mockReturnValue(passed);
    mockCommands({ test_connection: testConnection });
    renderDialog({ kind: "new", engine: "postgres" });
    fireEvent.click(screen.getByRole("button", { name: "Test Connection" }));
    const prompt = within(await screen.findByRole("dialog", { name: "Trust This SSH Server?" }));

    fireEvent.click(prompt.getByRole("button", { name: "Trust and Test" }));

    expect(await screen.findByText("Connected to PostgreSQL 18.1 in 12 ms")).toBeInTheDocument();
    expect(testConnection).toHaveBeenLastCalledWith(
      expect.objectContaining({ trustedHostKey: "SHA256:abc" }),
    );
  });
});
