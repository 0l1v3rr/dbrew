import { useMemo, useState } from "react";
import { ChangePreview } from "@/components/change-preview.tsx";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { type KeyChange, keyChangeCommands } from "@/features/keys/api.ts";
import type { KeyFormContext } from "@/features/keys/key-form-dialog.tsx";
import { useChangePreview } from "@/hooks/use-change-preview.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type DeleteKeyDialogProps = KeyFormContext & { name: string };

/** Asks to type "delete" and not the name, which can be very long: the command shows the key. */
export function DeleteKeyDialog({
  connectionId,
  production,
  name,
  onRun,
  onClose,
}: DeleteKeyDialogProps): React.JSX.Element {
  const [open, setOpen] = useState(true);
  const change = useMemo((): KeyChange => ({ kind: "delete", key: name }), [name]);
  const { text, error } = useChangePreview(
    (next: KeyChange) => keyChangeCommands(connectionId, next),
    change,
  );

  const close = (): void => {
    setOpen(false);
    onClose();
  };

  return (
    <ConfirmDeleteDialog
      open={open}
      title="Delete Key"
      description={
        <>
          The key and everything in it will be deleted.
          {production && (
            <span className="font-semibold text-destructive">
              {" "}
              This is a production connection.
            </span>
          )}
        </>
      }
      confirmText="delete"
      actionLabel="Delete Key"
      disabled={text === null}
      onOpenChange={(next) => {
        if (!next) {
          close();
        }
      }}
      onConfirm={() => {
        if (text !== null) {
          onRun(change, text).catch((failure: unknown) => {
            toast.add({
              title: "Could not delete the key",
              description: errorMessage(failure),
              type: "error",
            });
          });
          close();
        }
      }}
    >
      <ChangePreview
        text={text}
        error={error}
        language="redis"
        fallback={<Skeleton className="h-9" />}
      />
    </ConfirmDeleteDialog>
  );
}
