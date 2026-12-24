import { useState } from "react";
import { CodeBlock } from "@/components/code-block.tsx";
import { SqlCode } from "@/components/sql-code.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import type { McpApproval } from "@/features/mcp/api.ts";

export type McpApprovalDialogProps = {
  approval: McpApproval | null;
  onAnswer: (approved: boolean) => void;
};

export function McpApprovalDialog({
  approval,
  onAnswer,
}: McpApprovalDialogProps): React.JSX.Element {
  const [shown, setShown] = useState(approval);
  if (approval && approval !== shown) {
    setShown(approval);
  }

  return (
    <Dialog
      disablePointerDismissal
      open={approval !== null}
      onOpenChange={(open) => {
        if (!open) {
          onAnswer(false);
        }
      }}
    >
      <DialogContent showCloseButton={false} className="gap-0 overflow-hidden p-0 sm:max-w-xl">
        <div className="flex flex-col gap-2 p-6">
          <DialogTitle className="text-base font-medium">
            Allow This Change on Production?
          </DialogTitle>
          <DialogDescription>
            {shown?.client ?? "An AI client"} wants to run this SQL on{" "}
            <span className="font-medium text-foreground">{shown?.connection}</span>, a production
            connection. Nothing runs until you allow it.
          </DialogDescription>
        </div>
        <div className="flex flex-col gap-1.5 border-t bg-inset p-6">
          <span className="text-sm font-medium">SQL</span>
          <CodeBlock className="max-h-72">
            <SqlCode>{shown?.sql ?? ""}</SqlCode>
          </CodeBlock>
        </div>
        <DialogFooter className="border-t px-6 py-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onAnswer(false);
            }}
          >
            Deny
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              onAnswer(true);
            }}
          >
            Run on Production
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
