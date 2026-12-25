import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DatabaseOptions } from "@/bindings.gen.ts";
import type { Connection } from "@/features/connections/types.ts";
import { CreateDatabaseForm } from "@/features/structure/create-database-form.tsx";
import { mockCommands } from "@/test/tauri.ts";

const connection: Connection = {
  id: "c1",
  name: "Shop Dev",
  engine: "postgres",
  host: "localhost:5432",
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

const options: DatabaseOptions = {
  encodings: [
    { name: "LATIN1", collations: ["C"] },
    { name: "UTF8", collations: ["C", "en_US.utf8", "hu_HU.utf8"] },
  ],
  defaultEncoding: "UTF8",
  defaultCollation: "en_US.utf8",
  showsEveryDatabase: false,
};

type Handlers = Parameters<typeof mockCommands>[0];

function renderForm(handlers: Handlers, onRun = vi.fn(() => Promise.resolve())): void {
  mockCommands({
    load_database_options: () => options,
    structure_change_sql: () => 'CREATE DATABASE "analytics";',
    ...handlers,
  });
  render(<CreateDatabaseForm connection={connection} onRun={onRun} onClose={vi.fn()} />);
}

async function showsDefault(field: string, value: string): Promise<void> {
  await waitFor(() => {
    expect(screen.getByRole("combobox", { name: field })).toHaveValue(value);
  });
}

function openList(field: string): void {
  const input = screen.getByRole("combobox", { name: field });
  fireEvent.focus(input);
  fireEvent.keyDown(input, { key: "ArrowDown" });
}

async function pick(field: string, option: string): Promise<void> {
  openList(field);
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

describe("CreateDatabaseForm", () => {
  beforeEach(() => {
    Element.prototype.getAnimations = () => [];
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("says that it creates a new database and does not connect to one", async () => {
    renderForm({});

    expect(await screen.findByRole("dialog", { name: "Create Database" })).toHaveTextContent(
      "Creates a new, empty database on localhost:5432. To connect to one that already exists, add a connection instead.",
    );
    expect(screen.getByRole("button", { name: "Create Database" })).toBeDisabled();
  });

  it("runs the SQL it shows, with the defaults of the server", async () => {
    const sql = vi.fn(() => 'CREATE DATABASE "analytics";');
    const onRun = vi.fn(() => Promise.resolve());
    renderForm({ structure_change_sql: sql }, onRun);
    await showsDefault("Encoding", "Default (UTF8)");
    await showsDefault("Collation", "Default (en_US.utf8)");

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: " analytics " } });
    await screen.findByText(/CREATE DATABASE/);
    fireEvent.click(screen.getByRole("button", { name: "Create Database" }));

    const change = {
      kind: "createDatabase",
      name: "analytics",
      encoding: null,
      collation: null,
    };
    await waitFor(() => {
      expect(onRun).toHaveBeenCalledWith(change, 'CREATE DATABASE "analytics";');
    });
    expect(sql).toHaveBeenCalledWith({ id: "c1", change });
  });

  it("offers the collations of the encoding and forgets one that no longer fits", async () => {
    const sql = vi.fn(() => "CREATE DATABASE ...;");
    renderForm({ structure_change_sql: sql });
    await showsDefault("Encoding", "Default (UTF8)");
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "analytics" } });

    await pick("Collation", "hu_HU.utf8");
    await waitFor(() => {
      expect(sql).toHaveBeenLastCalledWith({
        id: "c1",
        change: {
          kind: "createDatabase",
          name: "analytics",
          encoding: null,
          collation: "hu_HU.utf8",
        },
      });
    });
    await pick("Encoding", "LATIN1");

    await waitFor(() => {
      expect(sql).toHaveBeenLastCalledWith({
        id: "c1",
        change: {
          kind: "createDatabase",
          name: "analytics",
          encoding: "LATIN1",
          collation: null,
        },
      });
    });
    openList("Collation");
    expect(await screen.findByRole("option", { name: "C" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "hu_HU.utf8" })).not.toBeInTheDocument();
  });

  it("stays open with the message of the database when it cannot be created", async () => {
    renderForm(
      {},
      vi.fn(() => Promise.reject(new Error('database "analytics" already exists'))),
    );

    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "analytics" } });
    await screen.findByText(/CREATE DATABASE/);
    fireEvent.click(screen.getByRole("button", { name: "Create Database" }));

    expect(await screen.findByText('database "analytics" already exists')).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Create Database" })).toBeInTheDocument();
  });

  it("says where a new database shows up when no connection is needed for it", async () => {
    renderForm({ load_database_options: () => ({ ...options, showsEveryDatabase: true }) });

    expect(
      await screen.findByText("It shows up in Shop Dev, which lists every database of the server."),
    ).toBeInTheDocument();
  });
});
