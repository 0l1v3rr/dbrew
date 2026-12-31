import { useState } from "react";
import { ChangePreview } from "@/components/change-preview.tsx";
import type { SqlCodeProps } from "@/components/sql-code.tsx";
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
import { useChangePreview } from "@/hooks/use-change-preview.ts";
import { errorMessage } from "@/lib/error-message.ts";
import { cn } from "@/lib/utils.ts";

export type ChangeFormDialogProps<T> = {
  production: boolean;
  /** Gives the SQL or the commands of a change. */
  loadPreview: (change: T) => Promise<string>;
  language?: SqlCodeProps["language"];
  /** Runs what was shown; fails with the message of the database. */
  onRun: (change: T, shown: string) => Promise<void>;
  onClose: () => void;
  title: string;
  description: string;
  actionLabel: string;
  /** Null while the form is incomplete or changes nothing. Memoize it. */
  change: T | null;
  /** What to do to get a change, shown where the preview will be. */
  hint: string;
  className?: string;
  children: React.ReactNode;
};

/** A form for one change: its fields, then what it will run, which the action runs. */
export function ChangeFormDialog<T>({
  loadPreview,
  language,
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
}: ChangeFormDialogProps<T>): React.JSX.Element {
  const [open, setOpen] = useState(true);
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<{ change: T; message: string } | null>(null);
  const { text, shown, error } = useChangePreview(loadPreview, change);
  // The message of a failed run stays until the form changes.
  const message = failure !== null && failure.change === change ? failure.message : error;

  const run = async (): Promise<void> => {
    if (change === null || text === null || running) {
      return;
    }
    setRunning(true);
    try {
      await onRun(change, text);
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
            <ChangePreview
              text={shown}
              error={message}
              language={language}
              outdated={text === null}
              fallback={<p className="text-xs text-muted-foreground">{hint}</p>}
            />
          </div>
          <DialogFooter className="border-t px-6 py-4 sm:justify-between">
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={text === null || running}>
              {running && <Spinner data-icon="inline-start" />}
              {actionLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
