import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/ui/toast.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { demoConnections } from "@/features/connections/demo-connections.ts";
import { connectionName } from "@/features/connections/types.ts";
import { McpSettings } from "@/features/mcp/mcp-settings.tsx";
import { mockCommands } from "@/test/tauri.ts";

type Handlers = Parameters<typeof mockCommands>[0];

const status = { name: "dbrew-dev", enabled: true, port: 7481, running: true, error: null };

const call = {
  id: 1,
  at: "2026-12-18T10:00:00.000Z",
  client: "claude-code",
  connection: "Shop",
  tool: "query",
  statement: "SELECT * FROM products WHERE id = 1234",
  ok: true,
  outcome: "1 row",
  durationMs: 12,
};

function renderSettings(handlers: Handlers, setAiAccess = vi.fn()): void {
  mockCommands({ get_mcp_status: () => status, get_mcp_log: () => [], ...handlers });
  const connections = new Map(
    demoConnections.slice(0, 1).map((connection) => [connection.id, connection]),
  );
  render(
    <TooltipProvider>
      <McpSettings store={{ connections, setAiAccess }} />
      <Toaster />
    </TooltipProvider>,
  );
}

function mockClipboard(): ReturnType<typeof vi.fn<(text: string) => Promise<void>>> {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
}

describe("McpSettings", () => {
  it("shows where the server runs", async () => {
    renderSettings({});

    expect(await screen.findByText(/Running on 127\.0\.0\.1:7481/)).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "MCP server" })).toBeChecked();
  });

  it("shows why the server is not running", async () => {
    renderSettings({
      get_mcp_status: () => ({
        ...status,
        running: false,
        error: "Port 7481 is already in use. Pick another port.",
      }),
    });

    expect(
      await screen.findByText("Port 7481 is already in use. Pick another port."),
    ).toBeInTheDocument();
  });

  it("switches the server off", async () => {
    const setSettings = vi.fn(() => ({ ...status, enabled: false, running: false }));
    renderSettings({ set_mcp_settings: setSettings });

    fireEvent.click(await screen.findByRole("switch", { name: "MCP server" }));

    expect(await screen.findByText(/AI clients cannot reach DBrew/)).toBeInTheDocument();
    expect(setSettings).toHaveBeenCalledWith({ settings: { enabled: false, port: 7481 } });
  });

  it("moves the server to another port", async () => {
    const setSettings = vi.fn(() => ({ ...status, port: 9000 }));
    renderSettings({ set_mcp_settings: setSettings });
    const port = await screen.findByRole("textbox", { name: "Port" });

    fireEvent.change(port, { target: { value: "9000" } });
    fireEvent.blur(port);

    expect(await screen.findByText(/Running on 127\.0\.0\.1:9000/)).toBeInTheDocument();
    expect(setSettings).toHaveBeenCalledWith({ settings: { enabled: true, port: 9000 } });
  });

  it("does not save a port outside the allowed range", async () => {
    const setSettings = vi.fn(() => status);
    renderSettings({ set_mcp_settings: setSettings });
    const port = await screen.findByRole("textbox", { name: "Port" });

    fireEvent.change(port, { target: { value: "80" } });
    fireEvent.blur(port);

    expect(port).toBeInvalid();
    expect(setSettings).not.toHaveBeenCalled();
  });

  it("keeps the token hidden until it is asked for", async () => {
    const getToken = vi.fn(() => "secret-token");
    renderSettings({ get_mcp_token: getToken });
    await screen.findByText(/Running on/);

    expect(getToken).not.toHaveBeenCalled();
    expect(screen.queryByText(/secret-token/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show Token" }));

    expect(await screen.findByText("secret-token")).toBeInTheDocument();
  });

  it("copies the setup with the real token while it is hidden", async () => {
    const writeText = mockClipboard();
    renderSettings({ get_mcp_token: () => "secret-token" });

    fireEvent.click(await screen.findByRole("button", { name: "Copy Claude Code Setup" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        'claude mcp add --transport http dbrew-dev http://127.0.0.1:7481/mcp --header "Authorization: Bearer secret-token"',
      );
    });
    expect(await screen.findByText("Copied the Claude Code setup")).toBeInTheDocument();
    expect(screen.queryByText(/secret-token/)).not.toBeInTheDocument();
  });

  it("shows the Codex setup with the token once it is shown", async () => {
    renderSettings({ get_mcp_token: () => "secret-token" });

    fireEvent.click(await screen.findByRole("tab", { name: "Codex" }));

    expect(
      await screen.findByText(/http_headers = \{ Authorization = "Bearer \*{8}" \}/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show Token" }));

    expect(
      await screen.findByText(/http_headers = \{ Authorization = "Bearer secret-token" \}/),
    ).toBeInTheDocument();
  });

  it("creates a new token only after the user confirmed", async () => {
    const newToken = vi.fn(() => "fresh-token");
    renderSettings({ new_mcp_token: newToken });

    fireEvent.click(await screen.findByRole("button", { name: "New Token" }));
    expect(newToken).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Create Token" }));

    expect(await screen.findByText("Created a new token")).toBeInTheDocument();
    expect(newToken).toHaveBeenCalledOnce();
  });

  it("changes what AI clients may do on a connection", async () => {
    const setAiAccess = vi.fn();
    const [connection] = demoConnections;
    if (!connection) {
      throw new Error("The demo data has no connection");
    }
    renderSettings({}, setAiAccess);

    fireEvent.click(
      await screen.findByRole("combobox", {
        name: `AI access for ${connectionName(connection)}`,
      }),
    );
    const option = await screen.findByRole("option", { name: "No Access" });
    fireEvent.keyDown(option, { key: "Enter" });

    expect(setAiAccess).toHaveBeenCalledWith(connection.id, "none");
  });

  it("lists the calls AI clients made and clears them", async () => {
    const clearLog = vi.fn(() => null);
    renderSettings({ get_mcp_log: () => [call], clear_mcp_log: clearLog });

    expect(await screen.findByText("SELECT * FROM products WHERE id = 1234")).toBeInTheDocument();
    expect(screen.getByText("1 row")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear" }));

    await waitFor(() => {
      expect(screen.queryByText("1 row")).not.toBeInTheDocument();
    });
    expect(clearLog).toHaveBeenCalledOnce();
  });
});
