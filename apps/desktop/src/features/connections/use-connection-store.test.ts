import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionInput } from "@/features/connections/api.ts";
import { UNGROUPED } from "@/features/connections/types.ts";
import { useConnectionStore } from "@/features/connections/use-connection-store.ts";
import { mockCommands } from "@/test/tauri.ts";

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
    mockCommands({
      list_projects: () => [{ id: "p1", name: "Shop", url: null, icon: null }],
      list_connections: () => [{ ...input, id: "c1", projectId: "p1" }],
    });

    const result = await renderStore();

    expect(result.current.layout).toEqual({ [UNGROUPED]: [], p1: ["c1"] });
    expect(result.current.connections.get("c1")).toMatchObject({
      host: "localhost:54320",
      database: "shop",
      environment: { kind: "development", label: "dev" },
    });
  });

  it("saves a new connection and adds it to the end of its project", async () => {
    const createConnection = vi.fn(() => ({ id: "c2", ...input }));
    mockCommands({
      list_projects: () => [{ id: "shop", name: "Shop", url: null, icon: null }],
      list_connections: () => [{ id: "c1", ...input }],
      create_connection: createConnection,
    });
    const result = await renderStore();
    const secrets = { fields: { password: "secret" }, sshPassword: null, sshPassphrase: null };

    await act(async () => {
      await result.current.createConnection(input, secrets);
    });

    expect(createConnection).toHaveBeenCalledWith({ connection: input, secrets });
    expect(result.current.layout.shop).toEqual(["c1", "c2"]);
  });

  it("saves the new order after a connection moves", async () => {
    const arrangeConnections = vi.fn(() => null);
    mockCommands({
      list_projects: () => [{ id: "shop", name: "Shop", url: null, icon: null }],
      list_connections: () => [{ id: "c1", ...input }],
      arrange_connections: arrangeConnections,
    });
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
    mockCommands({
      list_projects: () => [{ id: "shop", name: "Shop", url: null, icon: null }],
      list_connections: () => [{ ...input, id: "c1", projectId: null }],
      update_connection: updateConnection,
    });
    const result = await renderStore();
    const secrets = { fields: {}, sshPassword: null, sshPassphrase: null };
    const edited = { ...input, name: "Renamed" };

    await act(async () => {
      await result.current.updateConnection("c1", edited, secrets);
    });

    expect(updateConnection).toHaveBeenCalledWith({ id: "c1", connection: edited, secrets });
    expect(result.current.layout).toEqual({ [UNGROUPED]: [], shop: ["c1"] });
    expect(result.current.connections.get("c1")?.name).toBe("Renamed");
  });
});
