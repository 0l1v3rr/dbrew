import {
  answerMcpConnectionDraft,
  loadMcpConnectionDrafts,
  type McpConnectionDraft,
} from "@/features/mcp/api.ts";
import { useMcpQueue } from "@/features/mcp/use-mcp-queue.ts";

export type McpConnectionDrafts = {
  drafts: McpConnectionDraft[];
  /** `saved` is the id of the saved connection, or null when the form was closed. */
  answer: (id: number, saved: string | null) => void;
};

export function useMcpConnectionDrafts(): McpConnectionDrafts {
  const { items, take } = useMcpQueue(loadMcpConnectionDrafts);

  return {
    drafts: items,
    answer: (id, saved) => {
      if (take(id)) {
        // Only the AI client waits for the answer: the connection itself is saved or not already.
        answerMcpConnectionDraft(id, saved).catch(() => undefined);
      }
    },
  };
}
