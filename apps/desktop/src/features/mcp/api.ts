import { isTauri } from "@tauri-apps/api/core";
import {
  commands,
  events,
  type McpApproval_Serialize,
  type McpConnectionDraft_Serialize,
  type McpDiagram_Serialize,
  type McpDrawing,
  type McpLogEntry_Serialize,
  type McpStatus_Serialize,
} from "@/bindings.gen.ts";

export type McpStatus = McpStatus_Serialize;
export type McpLogEntry = McpLogEntry_Serialize;
export type McpApproval = McpApproval_Serialize;
export type McpConnectionDraft = McpConnectionDraft_Serialize;
export type McpDiagram = McpDiagram_Serialize;
export type { McpDrawing };

const demoStatus: McpStatus = {
  name: "dbrew",
  enabled: true,
  port: 7480,
  running: true,
  error: null,
};

const demoLog: McpLogEntry[] = [
  {
    id: 2,
    at: "2026-12-18T10:04:12.000Z",
    client: "claude-code",
    connection: "Shop Production",
    tool: "execute",
    statement: "UPDATE products SET price = 12.5 WHERE id = 1234",
    ok: false,
    outcome: 'AI access to Shop Production is "read", this needs "write"',
    durationMs: 1,
  },
  {
    id: 1,
    at: "2026-12-18T10:03:40.000Z",
    client: "claude-code",
    connection: "Shop Production",
    tool: "query",
    statement: "SELECT * FROM products WHERE id = 1234",
    ok: true,
    outcome: "1 row",
    durationMs: 14,
  },
];

export async function loadMcpStatus(): Promise<McpStatus> {
  return isTauri() ? commands.getMcpStatus() : demoStatus;
}

export async function saveMcpSettings(enabled: boolean, port: number): Promise<McpStatus> {
  if (!isTauri()) {
    return { ...demoStatus, enabled, port, running: enabled };
  }

  return commands.setMcpSettings({ enabled, port });
}

export async function loadMcpToken(): Promise<string> {
  return isTauri() ? commands.getMcpToken() : "demo-token";
}

export async function newMcpToken(): Promise<string> {
  return isTauri() ? commands.newMcpToken() : "new-demo-token";
}

export async function loadMcpLog(): Promise<McpLogEntry[]> {
  return isTauri() ? commands.getMcpLog() : demoLog;
}

export async function clearMcpLog(): Promise<void> {
  if (isTauri()) {
    await commands.clearMcpLog();
  }
}

export async function loadMcpApprovals(): Promise<McpApproval[]> {
  return isTauri() ? commands.listMcpApprovals() : [];
}

export async function answerMcpApproval(id: number, approved: boolean): Promise<void> {
  if (isTauri()) {
    await commands.answerMcpApproval(id, approved);
  }
}

export async function loadMcpConnectionDrafts(): Promise<McpConnectionDraft[]> {
  return isTauri() ? commands.listMcpConnectionDrafts() : [];
}

export async function answerMcpConnectionDraft(id: number, saved: string | null): Promise<void> {
  if (isTauri()) {
    await commands.answerMcpConnectionDraft(id, saved);
  }
}

export async function loadMcpDiagrams(): Promise<McpDiagram[]> {
  return isTauri() ? commands.listMcpDiagrams() : [];
}

export async function answerMcpDiagram(id: number, drawing: McpDrawing | null): Promise<void> {
  if (isTauri()) {
    await commands.answerMcpDiagram(id, drawing);
  }
}

export async function onMcpApprovalsChanged(listener: () => void): Promise<() => void> {
  if (!isTauri()) {
    return () => undefined;
  }

  return events.mcpApprovalsChanged.listen(listener);
}
