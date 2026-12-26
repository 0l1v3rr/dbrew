import { useState } from "react";
import type { StructureChange } from "@/bindings.gen.ts";
import { CodeBlock } from "@/components/code-block.tsx";
import { SqlCode } from "@/components/sql-code.tsx";
import { Alert, AlertDescription } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { FieldGroup } from "@/components/ui/field.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { useChangeSql } from "@/features/structure/use-change-sql.ts";
import { errorMessage } from "@/lib/error-message.ts";
import { cn } from "@/lib/utils.ts";

/** What every form of the Structure tab needs from the tab. */
export type StructureFormContext = {
  connectionId: string;
  production: boolean;
  /** Runs the SQL; fails with the message of the database. */
  onRun: (change: StructureChange, sql: string) => Promise<void>;
  onClose: () => void;
};

export type StructureFormDialogProps = StructureFormContext & {
  title: string;
  description: string;
  actionLabel: string;
  /** Null while the form is incomplete or changes nothing. Memoize it. */
  change: StructureChange | null;
  /** What to do to get a change, shown where the SQL will be. */
  hint: string;
  className?: string;
  children: React.ReactNode;
};

export function StructureFormDialog({
  connectionId,
  production,
  title,
  description,
  actionLabel,
  change,
  hint,
  className,
  children,
  onRun,
  onClose,
}: StructureFormDialogProps): React.JSX.Element {
  const [open, setOpen] = useState(true);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<{ change: StructureChange; message: string } | null>(null);
  const { sql, shown, error } = useChangeSql(connectionId, change);
  // The message of a failed run stays until the form changes.
  const message = failure !== null && failure.change === change ? failure.message : error;

  const run = async (): Promise<void> => {
    if (change === null || sql === null || running) {
      return;
    }
    setRunning(true);
    try {
      await onRun(change, sql);
      setOpen(false);
    } catch (reason) {
      setFailure({ change, message: errorMessage(reason) });
    } finally {
      setRunning(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!running) {
          setOpen(next);
        }
      }}
      onOpenChangeComplete={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        className={cn("gap-0 overflow-hidden p-0 sm:max-w-lg", className)}
      >
        <form
          className="flex max-h-[85vh] min-w-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            void run();
          }}
        >
          <div className="flex flex-col gap-1.5 px-6 pt-6 pb-4">
            <DialogTitle className="text-xl font-semibold">{title}</DialogTitle>
            <DialogDescription>
              {description}
              {production && (
                <span className="font-semibold text-destructive">
                  {" "}
                  This is a production connection.
                </span>
              )}
            </DialogDescription>
          </div>
          <FieldGroup className="min-h-0 gap-5 overflow-y-auto px-6 pt-1 pb-6 empty:hidden">
            {children}
          </FieldGroup>
          <div className="flex shrink-0 flex-col gap-3 border-t bg-inset px-6 py-4">
            {message !== null && (
              <Alert variant="destructive" className="border-transparent bg-destructive/10">
                <AlertDescription className="font-mono text-xs break-words whitespace-pre-wrap">
                  {message}
                </AlertDescription>
              </Alert>
            )}
            {shown === null ? (
              message === null && <p className="text-xs text-muted-foreground">{hint}</p>
            ) : (
              <CodeBlock className={cn("max-h-40", sql === null && "opacity-60")}>
                <SqlCode>{shown}</SqlCode>
              </CodeBlock>
            )}
          </div>
          <DialogFooter className="border-t px-6 py-4 sm:justify-between">
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={sql === null || running}>
              {running && <Spinner data-icon="inline-start" />}
              {actionLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
