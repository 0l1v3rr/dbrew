import { useEffect } from "react";
import type { DiagramTab } from "@/features/diagram/diagram-model.ts";
import {
  answerMcpDiagram,
  loadMcpDiagrams,
  type McpDiagram,
  type McpDrawing,
} from "@/features/mcp/api.ts";
import { useMcpQueue } from "@/features/mcp/use-mcp-queue.ts";
import type { SavedTab } from "@/features/settings/api.ts";

async function draw(request: McpDiagram, tabs: readonly SavedTab[]): Promise<McpDrawing> {
  const { drawMcpDiagram } = await import("@/features/diagram/draw-mcp-diagram.ts");
  const own = tabs.find(
    (tab): tab is DiagramTab => tab.kind === "diagram" && tab.connectionId === request.connectionId,
  );
  return drawMcpDiagram(request, own ?? null);
}

/** Draws the diagrams AI clients ask for, without showing anything in the app. */
export function useMcpDiagrams(tabs: readonly SavedTab[]): void {
  const { items, take } = useMcpQueue(loadMcpDiagrams);

  useEffect(() => {
    for (const request of items) {
      if (take(request.id)) {
        draw(request, tabs)
          .catch(() => null)
          .then((drawing) => answerMcpDiagram(request.id, drawing))
          .catch(() => undefined);
      }
    }
  }, [items, take, tabs]);
}
