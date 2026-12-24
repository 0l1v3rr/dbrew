import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { McpDiagram } from "@/features/mcp/api.ts";
import { useMcpDiagrams } from "@/features/mcp/use-mcp-diagrams.ts";
import { mockCommands } from "@/test/tauri.ts";

const request: McpDiagram = {
  id: 4,
  connectionId: "c1",
  schema: [],
  keys: [],
  details: [],
  allTables: true,
  keysOnly: null,
};

describe("useMcpDiagrams", () => {
  it("answers once, also when a diagram cannot be drawn", async () => {
    const answer = vi.fn(() => null);
    mockCommands({ list_mcp_diagrams: () => [request], answer_mcp_diagram: answer });

    const { rerender } = renderHook(
      ({ tabs }) => {
        useMcpDiagrams(tabs);
      },
      { initialProps: { tabs: [] } },
    );
    rerender({ tabs: [] });

    await waitFor(() => {
      expect(answer).toHaveBeenCalledExactlyOnceWith({ id: 4, drawing: null });
    });
  });
});
