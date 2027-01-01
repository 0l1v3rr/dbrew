import type { RowChange } from "@/bindings.gen.ts";
import { ChangeFormDialog } from "@/components/change-form-dialog.tsx";
import { tableChangesSql } from "@/features/table/api.ts";

export type ReviewChangesDialogProps = {
  connectionId: string;
  /** The id of the table. */
  table: string;
  title: string;
  production: boolean;
  /** Keep the same array while the dialog is open. */
  changes: RowChange[];
  onSave: (changes: RowChange[]) => Promise<void>;
  onClose: () => void;
};

/** Shows the SQL of the pending changes of a table and saves them. */
export function ReviewChangesDialog({
  connectionId,
  table,
  title,
  production,
  changes,
  onSave,
  onClose,
}: ReviewChangesDialogProps): React.JSX.Element {
  const count = changes.length;

  return (
    <ChangeFormDialog
      className="sm:max-w-xl"
      title={production ? "Save on Production?" : "Review Changes"}
      description={
        count === 1
          ? `1 change to ${title} will be saved.`
          : `${count.toLocaleString()} changes to ${title} will be saved in one transaction.`
      }
      production={production}
      actionLabel={production ? "Save on Production" : "Save Changes"}
      change={changes}
      hint="Loading the SQL..."
      loadPreview={(shown) => tableChangesSql(connectionId, table, shown)}
      onRun={onSave}
      onClose={onClose}
    >
      {null}
    </ChangeFormDialog>
  );
}
