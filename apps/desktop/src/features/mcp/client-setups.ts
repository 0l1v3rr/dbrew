export type ClientSetup = {
  id: string;
  label: string;
  hint: string;
  code: string;
};

export const HIDDEN_TOKEN = "********";

export function mcpUrl(port: number): string {
  return `http://127.0.0.1:${String(port)}/mcp`;
}

export function clientSetups(name: string, port: number, token: string): ClientSetup[] {
  const url = mcpUrl(port);
  const header = `Authorization: Bearer ${token}`;
  const config = {
    mcpServers: { [name]: { url, headers: { Authorization: `Bearer ${token}` } } },
  };

  return [
    {
      id: "claude-code",
      label: "Claude Code",
      hint: "Run this in a terminal. Add --scope user to have it in every project.",
      code: `claude mcp add --transport http ${name} ${url} --header "${header}"`,
    },
    {
      id: "cursor",
      label: "Cursor",
      hint: "Add this to ~/.cursor/mcp.json, or to .cursor/mcp.json in a project.",
      code: JSON.stringify(config, null, 2),
    },
    {
      id: "codex",
      label: "Codex",
      hint: "Add this to ~/.codex/config.toml, or to .codex/config.toml in a trusted project.",
      code: `[mcp_servers.${name}]\nurl = "${url}"\nhttp_headers = { Authorization = "Bearer ${token}" }`,
    },
    {
      id: "other",
      label: "Other",
      hint: "Any client that speaks MCP over HTTP: give it this URL and this header.",
      code: `${url}\n${header}`,
    },
  ];
}
