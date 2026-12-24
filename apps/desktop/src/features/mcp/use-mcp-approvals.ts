import { toast } from "@/components/ui/toast.tsx";
import { answerMcpApproval, loadMcpApprovals, type McpApproval } from "@/features/mcp/api.ts";
import { useMcpQueue } from "@/features/mcp/use-mcp-queue.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type McpApprovals = {
  approval: McpApproval | null;
  answer: (approved: boolean) => void;
};

export function useMcpApprovals(): McpApprovals {
  const { items, take } = useMcpQueue(loadMcpApprovals);
  const approval = items[0] ?? null;

  return {
    approval,
    answer: (approved) => {
      if (!approval || !take(approval.id)) {
        return;
      }
      answerMcpApproval(approval.id, approved).catch((error: unknown) => {
        toast.add({
          title: "Could not send the answer",
          description: errorMessage(error),
          type: "error",
        });
      });
    },
  };
}
