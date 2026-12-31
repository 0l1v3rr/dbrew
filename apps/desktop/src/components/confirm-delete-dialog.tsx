import { useState } from "react";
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";

export type ConfirmDeleteDialogProps = {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmText: string;
  actionLabel: string;
  /** Keeps the action off while what it needs is not ready, whatever was typed. */
  disabled?: boolean;
  children?: React.ReactNode;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

export function ConfirmDeleteDialog({
  open,
  title,
  description,
  confirmText,
  actionLabel,
  disabled = false,
  children,
  onOpenChange,
  onConfirm,
}: ConfirmDeleteDialogProps): React.JSX.Element {
  const [typed, setTyped] = useState("");
  const confirmed = typed === confirmText && !disabled;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setTyped("");
        }
        onOpenChange(next);
      }}
    >
      <DialogContent showCloseButton={false} className="gap-0 overflow-hidden p-0 sm:max-w-lg">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (confirmed) {
              setTyped("");
              onConfirm();
            }
          }}
        >
          <div className="flex flex-col gap-4 p-6">
            <DialogTitle className="text-xl font-semibold">{title}</DialogTitle>
            <DialogDescription className="text-foreground">{description}</DialogDescription>
            <Alert variant="destructive" className="border-transparent bg-destructive/10">
              <AlertDescription className="text-pretty">
                <p>
                  <span className="font-semibold">Warning:</span> This action is not reversible.
                  Please be certain.
                </p>
              </AlertDescription>
            </Alert>
          </div>
          <FieldGroup className="gap-5 border-t bg-inset p-6">
            {children}
            <Field>
              <FieldLabel htmlFor="confirm-delete-text" className="font-normal">
                <span>
                  Enter{" "}
                  <span className="font-semibold wrap-anywhere select-text">{confirmText}</span> to
                  continue:
                </span>
              </FieldLabel>
              <Input
                id="confirm-delete-text"
                className="bg-background"
                autoComplete="off"
                spellCheck={false}
                value={typed}
                onChange={(event) => {
                  setTyped(event.target.value);
                }}
              />
            </Field>
          </FieldGroup>
          <DialogFooter className="border-t px-6 py-4 sm:justify-between">
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" variant="destructive" disabled={!confirmed}>
              {actionLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
