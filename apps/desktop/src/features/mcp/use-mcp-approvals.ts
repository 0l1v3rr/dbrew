import { useEffect, useState } from "react";
import { toast } from "@/components/ui/toast.tsx";
import {
  answerMcpApproval,
  loadMcpApprovals,
  type McpApproval,
  onMcpApprovalsChanged,
} from "@/features/mcp/api.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type McpApprovals = {
  approval: McpApproval | null;
  answer: (approved: boolean) => void;
};

export function useMcpApprovals(): McpApprovals {
  const [approvals, setApprovals] = useState<McpApproval[]>([]);

  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;

    function refresh(): void {
      loadMcpApprovals().then(
        (next) => {
          if (active) {
            setApprovals(next);
          }
        },
        () => undefined,
      );
    }

    refresh();
    onMcpApprovalsChanged(refresh).then(
      (unlisten) => {
        if (active) {
          stop = unlisten;
          refresh();
        } else {
          unlisten();
        }
      },
      () => undefined,
    );
    return () => {
      active = false;
      stop?.();
    };
  }, []);

  const approval = approvals[0] ?? null;

  return {
    approval,
    answer: (approved) => {
      if (!approval) {
        return;
      }
      setApprovals((current) => current.filter((entry) => entry.id !== approval.id));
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
