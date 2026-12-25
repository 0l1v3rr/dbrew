import { emit } from "@tauri-apps/api/event";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionInput } from "@/features/connections/api.ts";
import { UNGROUPED } from "@/features/connections/types.ts";
import { useConnectionStore } from "@/features/connections/use-connection-store.ts";
import { mockCommands } from "@/test/tauri.ts";

type Handlers = Parameters<typeof mockCommands>[0];

function mockStore(handlers: Handlers): void {
  mockCommands({
    list_projects: () => [{ id: "shop", name: "Shop", url: null, icon: null }],
    list_connections: () => [{ id: "c1", ...input }],
    connections_to_reconnect: () => [],
    ...handlers,
  });
}

const ordersSchema = [
  {
    id: "public",
    label: "public",
    kind: { type: "schema" },
    detail: null,
    children: [
      { id: "public.orders", label: "orders", kind: { type: "table" }, detail: null, children: [] },
    ],
  },
];

async function renderStore(): Promise<{ current: ReturnType<typeof useConnectionStore> }> {
  const { result } = renderHook(() => useConnectionStore());
  await waitFor(() => {
    expect(result.current.projects).not.toHaveLength(0);
  });
  return result;
}

const input: ConnectionInput = {
  projectId: "shop",
  name: null,
  engine: "postgres",
  environment: "development",
  aiAccess: "read",
  config: {
    endpoint: { kind: "server", host: "localhost", port: 54320, ssh: null },
    authMethod: "password",
    values: { database: "shop", user: "dbrew" },
    savedSecrets: ["password"],
  },
};

describe("useConnectionStore", () => {
  it("moves the connections of a deleted project out of it", async () => {
    const result = await renderStore();
    const shopConnections = result.current.layout.shop ?? [];

    act(() => {
      result.current.deleteProject("shop", false);
    });

    expect(result.current.projects.map((project) => project.id)).not.toContain("shop");
    expect(result.current.layout[UNGROUPED]).toEqual(expect.arrayContaining(shopConnections));
  });

  it("removes the connections with the project when asked to", async () => {
    const result = await renderStore();
    const ungrouped = result.current.layout[UNGROUPED];

    act(() => {
      result.current.deleteProject("shop", true);
    });

    expect(result.current.layout.shop).toBeUndefined();
    expect(result.current.layout[UNGROUPED]).toEqual(ungrouped);
  });

  it("shows a project an AI client created", async () => {
    const created = { id: "blog", name: "Blog", url: null, icon: null };
    const projects = [{ id: "shop", name: "Shop", url: null, icon: null }];
    mockStore({ list_projects: () => projects });
    const result = await renderStore();
    projects.push(created);

    await act(() => emit("workspace-changed"));

    await waitFor(() => {
      expect(result.current.projects).toContainEqual(created);
    });
    expect(result.current.layout).toMatchObject({ shop: ["c1"], blog: [] });
  });

  it("shows a connection an AI client added and keeps the open one open", async () => {
    const stored = [{ ...input, id: "c1" }];
    mockStore({
      list_connections: () => stored,
      open_connection: () => ({ status: "connected" }),
      load_schema: () => ordersSchema,
    });
    const result = await renderStore();
    await act(async () => {
      await result.current.connect("c1");
    });
    stored.push({ ...input, id: "c2" });

    await act(() => emit("workspace-changed"));

    await waitFor(() => {
      expect(result.current.layout.shop).toEqual(["c1", "c2"]);
    });
    expect(result.current.connections.get("c1")?.status).toBe("connected");
    expect(result.current.connections.get("c2")?.status).toBe("disconnected");
  });

  it("adds the connection of a new database below its server and opens it", async () => {
    const stored = [
      { ...input, id: "c1" },
      { ...input, id: "c2" },
    ];
    const addConnection = vi.fn(() => {
      stored.splice(1, 0, { ...input, id: "c3" });
      return "c3";
    });
    mockStore({
      list_connections: () => stored,
      add_database_connection: addConnection,
      open_connection: () => ({ status: "connected" }),
      load_schema: () => ordersSchema,
    });
    const result = await renderStore();
    let shownBy = "";

    await act(async () => {
      shownBy = await result.current.addDatabase("c1", "analytics");
    });

    expect(addConnection).toHaveBeenCalledWith({ id: "c1", database: "analytics" });
    expect(shownBy).toBe("c3");
    expect(result.current.layout.shop).toEqual(["c1", "c3", "c2"]);
    expect(result.current.restoredIds).toEqual(["c3"]);
    await waitFor(() => {
      expect(result.current.connections.get("c3")?.status).toBe("connected");
    });
  });

  it("reloads a connection that shows the new database itself", async () => {
    const loadSchema = vi.fn(() => ordersSchema);
    mockStore({ add_database_connection: () => null, load_schema: loadSchema });
    const result = await renderStore();

    await act(async () => {
      await result.current.addDatabase("c1", "analytics");
    });

    expect(loadSchema).toHaveBeenCalledWith({ id: "c1" });
    expect(result.current.layout.shop).toEqual(["c1"]);
  });

  it("moves a connection to the end of another project", async () => {
    const result = await renderStore();

    act(() => {
      result.current.moveConnection("shop-dev", "blog");
    });

    expect(result.current.layout.shop).not.toContain("shop-dev");
    expect(result.current.layout.blog?.at(-1)).toBe("shop-dev");
  });

  it("adds an empty project and returns its id", async () => {
    const result = await renderStore();
    let id = "";

    await act(async () => {
      id = await result.current.addProject();
    });

    expect(result.current.projects.at(-1)).toEqual({
      id,
      name: "New Project",
      url: null,
      icon: null,
    });
    expect(result.current.layout[id]).toEqual([]);
  });

  it("loads stored connections into their projects", async () => {
    mockStore({
      list_projects: () => [{ id: "p1", name: "Shop", url: null, icon: null }],
      list_connections: () => [{ ...input, id: "c1", projectId: "p1" }],
    });

    const result = await renderStore();

    expect(result.current.layout).toEqual({ [UNGROUPED]: [], p1: ["c1"] });
    expect(result.current.connections.get("c1")).toMatchObject({
      host: "localhost:54320",
      database: "shop",
      environment: "development",
      aiAccess: "read",
    });
  });

  it("saves a new connection and adds it to the end of its project", async () => {
    const createConnection = vi.fn(() => ({ id: "c2", ...input }));
    mockStore({ create_connection: createConnection });
    const result = await renderStore();
    const secrets = { password: "secret" };

    await act(async () => {
      await result.current.createConnection(input, secrets);
    });

    expect(createConnection).toHaveBeenCalledWith({ connection: input, secrets });
    expect(result.current.layout.shop).toEqual(["c1", "c2"]);
  });

  it("duplicates a connection right below it without its secrets", async () => {
    const copy = {
      ...input,
      name: "shop copy",
      config: { ...input.config, savedSecrets: [] },
    };
    const createConnection = vi.fn(() => ({ ...copy, id: "c3" }));
    const arrangeConnections = vi.fn(() => null);
    mockStore({
      list_connections: () => [
        { ...input, id: "c1" },
        { ...input, id: "c2", name: "Other" },
      ],
      create_connection: createConnection,
      arrange_connections: arrangeConnections,
    });
    const result = await renderStore();

    await act(async () => {
      await result.current.duplicateConnection("c1");
    });

    expect(createConnection).toHaveBeenCalledWith({ connection: copy, secrets: {} });
    expect(result.current.layout.shop).toEqual(["c1", "c3", "c2"]);
    expect(result.current.connections.get("c3")).toMatchObject({
      name: "shop copy",
      status: "disconnected",
    });
    await waitFor(() => {
      expect(arrangeConnections).toHaveBeenCalledWith({
        groups: [
          { projectId: null, connectionIds: [] },
          { projectId: "shop", connectionIds: ["c1", "c3", "c2"] },
        ],
      });
    });
  });

  it("saves the new order after a connection moves", async () => {
    const arrangeConnections = vi.fn(() => null);
    mockStore({ arrange_connections: arrangeConnections });
    const result = await renderStore();

    act(() => {
      result.current.moveConnection("c1", UNGROUPED);
    });

    await waitFor(() => {
      expect(arrangeConnections).toHaveBeenCalledWith({
        groups: [
          { projectId: null, connectionIds: ["c1"] },
          { projectId: "shop", connectionIds: [] },
        ],
      });
    });
  });

  it("saves an edited connection and moves it to its new project", async () => {
    const updateConnection = vi.fn(() => ({ ...input, id: "c1", name: "Renamed" }));
    mockStore({
      list_connections: () => [{ ...input, id: "c1", projectId: null }],
      update_connection: updateConnection,
    });
    const result = await renderStore();
    const secrets = {};
    const edited = { ...input, name: "Renamed" };

    await act(async () => {
      await result.current.updateConnection("c1", edited, secrets);
    });

    expect(updateConnection).toHaveBeenCalledWith({ id: "c1", connection: edited, secrets });
    expect(result.current.layout).toEqual({ [UNGROUPED]: [], shop: ["c1"] });
    expect(result.current.connections.get("c1")?.name).toBe("Renamed");
  });

  it("opens a connection and loads its schema", async () => {
    const openConnection = vi.fn(() => ({ status: "connected" }));
    mockStore({ open_connection: openConnection, load_schema: () => ordersSchema });
    const result = await renderStore();

    await act(async () => {
      await result.current.connect("c1");
    });

    expect(openConnection).toHaveBeenCalledWith({
      id: "c1",
      secrets: null,
      trustedHostKey: null,
    });
    expect(result.current.connections.get("c1")).toMatchObject({
      status: "connected",
      schema: [{ id: "public", kind: "schema", children: [{ label: "orders", kind: "table" }] }],
    });
  });

  it("asks for the secrets a connection does not save", async () => {
    const fields = [{ key: "password", label: "Password", kind: { type: "secret" } }];
    mockStore({ open_connection: () => ({ status: "secretsNeeded", fields }) });
    const result = await renderStore();

    await act(async () => {
      await result.current.connect("c1");
    });

    expect(result.current.secretRequest).toEqual({ connectionId: "c1", fields });
    expect(result.current.connections.get("c1")?.status).toBe("disconnected");
  });

  it("asks to trust an SSH server it does not know and keeps the typed secrets", async () => {
    const hostKey = { host: "bastion", port: 22, fingerprint: "SHA256:abc", changed: false };
    mockStore({ open_connection: () => ({ status: "hostKeyNeeded", hostKey }) });
    const result = await renderStore();
    const secrets = { "ssh-password": "typed" };

    await act(async () => {
      await result.current.connect("c1", secrets);
    });

    expect(result.current.hostKeyRequest).toEqual({ connectionId: "c1", hostKey, secrets });
    expect(result.current.connections.get("c1")?.status).toBe("disconnected");
  });

  it("connects with the SSH server key the user trusted", async () => {
    const openConnection = vi.fn(() => ({ status: "connected" }));
    mockStore({ open_connection: openConnection, load_schema: () => ordersSchema });
    const result = await renderStore();

    await act(async () => {
      await result.current.connect("c1", undefined, "SHA256:abc");
    });

    expect(openConnection).toHaveBeenCalledWith({
      id: "c1",
      secrets: null,
      trustedHostKey: "SHA256:abc",
    });
  });

  it("keeps the message of the database when connecting fails", async () => {
    mockStore({
      open_connection: () => Promise.reject(new Error("password authentication failed")),
    });
    const result = await renderStore();

    await act(async () => {
      await result.current.connect("c1");
    });

    expect(result.current.connections.get("c1")).toMatchObject({
      status: "failed",
      error: "password authentication failed",
    });
  });

  it("opens the connections that were open last time", async () => {
    mockStore({
      connections_to_reconnect: () => ["c1"],
      open_connection: () => ({ status: "connected" }),
      load_schema: () => ordersSchema,
    });

    const result = await renderStore();

    await waitFor(() => {
      expect(result.current.connections.get("c1")?.status).toBe("connected");
    });
    expect(result.current.restoredIds).toEqual(["c1"]);
  });

  it("does not ask for a password while reconnecting at startup", async () => {
    const openConnection = vi.fn(() => ({ status: "secretsNeeded", fields: [] }));
    mockStore({ connections_to_reconnect: () => ["c1"], open_connection: openConnection });

    const result = await renderStore();

    await waitFor(() => {
      expect(openConnection).toHaveBeenCalled();
    });
    expect(result.current.secretRequest).toBeNull();
  });

  it("reloads the schema on refresh", async () => {
    const loadSchema = vi.fn(() => ordersSchema);
    mockStore({ open_connection: () => ({ status: "connected" }), load_schema: loadSchema });
    const result = await renderStore();
    await act(async () => {
      await result.current.connect("c1");
    });

    await act(async () => {
      await result.current.refresh("c1");
    });

    expect(loadSchema).toHaveBeenCalledTimes(2);
    expect(result.current.connections.get("c1")?.status).toBe("connected");
  });

  it("closes the connection on disconnect", async () => {
    const closeConnection = vi.fn(() => null);
    mockStore({
      open_connection: () => ({ status: "connected" }),
      load_schema: () => ordersSchema,
      close_connection: closeConnection,
    });
    const result = await renderStore();
    await act(async () => {
      await result.current.connect("c1");
    });

    act(() => {
      result.current.disconnect("c1");
    });

    await waitFor(() => {
      expect(closeConnection).toHaveBeenCalledWith({ id: "c1" });
    });
    expect(result.current.connections.get("c1")).toMatchObject({
      status: "disconnected",
      schema: [],
    });
  });

  it("saves what AI clients may do on a connection", async () => {
    const setAiAccess = vi.fn(() => null);
    mockStore({ set_connection_ai_access: setAiAccess });
    const result = await renderStore();

    act(() => {
      result.current.setAiAccess("c1", "none");
    });

    expect(result.current.connections.get("c1")?.aiAccess).toBe("none");
    await waitFor(() => {
      expect(setAiAccess).toHaveBeenCalledWith({ id: "c1", access: "none" });
    });
  });

  it("connects again after a connected connection was edited", async () => {
    const openConnection = vi.fn(() => ({ status: "connected" }));
    mockStore({
      open_connection: openConnection,
      load_schema: () => ordersSchema,
      update_connection: () => ({ ...input, id: "c1" }),
    });
    const result = await renderStore();
    await act(async () => {
      await result.current.connect("c1");
    });

    await act(async () => {
      await result.current.updateConnection("c1", input, {});
    });

    await waitFor(() => {
      expect(openConnection).toHaveBeenCalledTimes(2);
    });
  });

  it("connects again after a failed connection was edited", async () => {
    const openConnection = vi
      .fn()
      .mockRejectedValueOnce(new Error("Connection refused"))
      .mockResolvedValue({ status: "connected" });
    mockStore({
      open_connection: openConnection,
      load_schema: () => ordersSchema,
      update_connection: () => ({ ...input, id: "c1" }),
    });
    const result = await renderStore();
    await act(async () => {
      await result.current.connect("c1");
    });

    await act(async () => {
      await result.current.updateConnection("c1", input, {});
    });

    await waitFor(() => {
      expect(result.current.connections.get("c1")?.status).toBe("connected");
    });
  });
});
