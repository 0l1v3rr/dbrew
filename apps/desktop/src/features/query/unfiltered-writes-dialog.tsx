import { useState } from "react";
import { CodeBlock } from "@/components/code-block.tsx";
import { ProductionWarning } from "@/components/production-warning.tsx";
import { SqlCode } from "@/components/sql-code.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";

export type UnfilteredWritesDialogProps = {
  /** The statements without a WHERE, or null while there is nothing to ask. */
  statements: readonly string[] | null;
  production: boolean;
  onRun: () => void;
  onCancel: () => void;
};

export function UnfilteredWritesDialog({
  statements,
  production,
  onRun,
  onCancel,
}: UnfilteredWritesDialogProps): React.JSX.Element {
  // The last statements stay on screen while the dialog closes.
  const [last, setLast] = useState(statements);
  if (statements !== null && statements !== last) {
    setLast(statements);
  }
  const shown = statements ?? last ?? [];

  return (
    <AlertDialog
      open={statements !== null}
      onOpenChange={(open) => {
        if (!open) {
          onCancel();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Run Without WHERE?</AlertDialogTitle>
          <AlertDialogDescription>
            {shown.length === 1
              ? "This statement has no WHERE, so it can change every row of the table."
              : "These statements have no WHERE, so they can change every row of their tables."}
            {production && <ProductionWarning />}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <CodeBlock className="max-h-60 min-w-0">
          <SqlCode>{shown.map((statement) => `${statement};`).join("\n\n")}</SqlCode>
        </CodeBlock>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onRun}>
            Run Anyway
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
