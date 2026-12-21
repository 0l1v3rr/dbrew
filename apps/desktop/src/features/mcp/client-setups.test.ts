import { describe, expect, it } from "vitest";
import { clientSetups } from "@/features/mcp/client-setups.ts";

function codeOf(id: string): string {
  return clientSetups("dbrew-dev", 7481, "secret").find((setup) => setup.id === id)?.code ?? "";
}

describe("clientSetups", () => {
  it("builds the command that adds the server to Claude Code", () => {
    expect(codeOf("claude-code")).toBe(
      'claude mcp add --transport http dbrew-dev http://127.0.0.1:7481/mcp --header "Authorization: Bearer secret"',
    );
  });

  it("builds the JSON that Cursor reads", () => {
    expect(JSON.parse(codeOf("cursor"))).toEqual({
      mcpServers: {
        "dbrew-dev": {
          url: "http://127.0.0.1:7481/mcp",
          headers: { Authorization: "Bearer secret" },
        },
      },
    });
  });

  it("builds the TOML that Codex reads", () => {
    expect(codeOf("codex")).toBe(
      '[mcp_servers.dbrew-dev]\nurl = "http://127.0.0.1:7481/mcp"\nhttp_headers = { Authorization = "Bearer secret" }',
    );
  });

  it("gives other clients the URL and the header", () => {
    expect(codeOf("other")).toBe("http://127.0.0.1:7481/mcp\nAuthorization: Bearer secret");
  });
});
