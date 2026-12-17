import { useState } from "react";
import type { ConnectionSecrets, Field } from "@/bindings.gen.ts";
import { FormField } from "@/components/form-field.tsx";
import { PasswordInput } from "@/components/password-input.tsx";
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

export type ConnectionSecretsDialogProps = {
  fields: Field[] | null;
  title: string;
  actionLabel: string;
  onSubmit: (secrets: ConnectionSecrets) => void;
  onClose: () => void;
};

export function ConnectionSecretsDialog({
  fields,
  title,
  actionLabel,
  onSubmit,
  onClose,
}: ConnectionSecretsDialogProps): React.JSX.Element {
  const [shown, setShown] = useState({ fields, title });
  const [values, setValues] = useState<ConnectionSecrets>({});
  if (fields && fields !== shown.fields) {
    setShown({ fields, title });
    setValues({});
  }

  return (
    <Dialog
      open={fields !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent showCloseButton={false} className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onSubmit(values);
          }}
        >
          <div className="flex flex-col gap-2 p-6">
            <DialogTitle className="text-base font-medium">{shown.title}</DialogTitle>
            <DialogDescription>
              Not saved for this connection. It is used to connect and never stored.
            </DialogDescription>
          </div>
          <FieldGroup className="gap-5 border-t bg-inset p-6">
            {(shown.fields ?? []).map((field) => (
              <FormField key={field.key} id={`secret-${field.key}`} label={field.label}>
                <PasswordInput
                  id={`secret-${field.key}`}
                  className="bg-background"
                  value={values[field.key] ?? ""}
                  onChange={(event) => {
                    setValues({ ...values, [field.key]: event.target.value });
                  }}
                />
              </FormField>
            ))}
          </FieldGroup>
          <DialogFooter className="border-t px-6 py-4">
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit">{actionLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
