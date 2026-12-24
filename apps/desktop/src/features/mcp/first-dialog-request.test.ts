import { describe, expect, it } from "vitest";
import { demoConnections } from "@/features/connections/demo-connections.ts";
import type { McpConnectionDraft } from "@/features/mcp/api.ts";
import { firstDialogRequest } from "@/features/mcp/first-dialog-request.ts";

const connections = new Map(demoConnections.map((entry) => [entry.id, entry]));

function draft(id: number, connectionId: string | null): McpConnectionDraft {
  return {
    id,
    client: null,
    connectionId,
    connection: {
      projectId: "shop",
      name: "Shop",
      engine: "sqlite",
      environment: null,
      aiAccess: "read",
      config: {
        endpoint: { kind: "file", path: "/data/shop.sqlite" },
        authMethod: null,
        values: {},
        savedSecrets: [],
      },
    },
    changes: [],
  };
}

describe("firstDialogRequest", () => {
  it("opens an edit of the saved connection", () => {
    const request = firstDialogRequest([draft(1, "shop-dev"), draft(2, null)], connections);

    expect(request).toMatchObject({
      kind: "edit",
      connection: { id: "shop-dev" },
      proposal: { id: 1, projectId: "shop" },
    });
  });

  it("passes over an edit of a connection that is gone", () => {
    const request = firstDialogRequest([draft(1, "deleted"), draft(2, null)], connections);

    expect(request).toMatchObject({ kind: "new", engine: "sqlite", proposal: { id: 2 } });
  });

  it("opens nothing while no draft waits", () => {
    expect(firstDialogRequest([], connections)).toBeNull();
  });
});
