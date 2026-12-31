import type { KeyChange } from "@/features/keys/api.ts";
import { DeleteKeyDialog } from "@/features/keys/delete-key-dialog.tsx";
import { ExpireKeyForm } from "@/features/keys/expire-key-form.tsx";
import { KeyFormDialog, type KeyFormContext } from "@/features/keys/key-form-dialog.tsx";
import { NewKeyForm } from "@/features/keys/new-key-form.tsx";
import { RenameKeyForm } from "@/features/keys/rename-key-form.tsx";

export type KeyRequest =
  | { kind: "create" }
  | { kind: "rename" | "expire" | "delete"; name: string }
  | { kind: "review"; change: KeyChange };

export type KeyDialogProps = KeyFormContext & { request: KeyRequest };

/** The dialog for what the user wants to do with a key. */
export function KeyDialog({ request, ...context }: KeyDialogProps): React.JSX.Element {
  switch (request.kind) {
    case "create":
      return <NewKeyForm {...context} />;
    case "rename":
      return <RenameKeyForm {...context} name={request.name} />;
    case "expire":
      return <ExpireKeyForm {...context} name={request.name} />;
    case "delete":
      return <DeleteKeyDialog {...context} name={request.name} />;
    case "review":
      return (
        <KeyFormDialog
          {...context}
          title="Review Changes"
          description="The commands run together. Nothing runs when the key has changed in the meantime."
          actionLabel="Save Changes"
          change={request.change}
          hint="Loading the commands."
        >
          {null}
        </KeyFormDialog>
      );
  }
}
