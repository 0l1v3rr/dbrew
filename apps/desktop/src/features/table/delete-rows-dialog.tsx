import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog.tsx";

export type DeleteRowsDialogProps = {
  open: boolean;
  table: string;
  rows: readonly string[];
  onCancel: () => void;
  onConfirm: () => void;
};

const shownRows = 5;

export function DeleteRowsDialog({
  open,
  table,
  rows,
  onCancel,
  onConfirm,
}: DeleteRowsDialogProps): React.JSX.Element {
  const count = rows.length === 1 ? "1 row" : `${rows.length.toLocaleString()} rows`;

  return (
    <ConfirmDeleteDialog
      open={open}
      title={rows.length === 1 ? "Delete Row" : `Delete ${rows.length.toLocaleString()} Rows`}
      description={`${count} will be deleted from ${table} right away, without waiting for Save.`}
      confirmText={table}
      actionLabel={rows.length === 1 ? "Delete Row" : "Delete Rows"}
      onOpenChange={(next) => {
        if (!next) {
          onCancel();
        }
      }}
      onConfirm={onConfirm}
    >
      <ul className="flex flex-col gap-1 font-mono text-xs">
        {rows.slice(0, shownRows).map((row) => (
          <li key={row} className="truncate">
            {row}
          </li>
        ))}
        {rows.length > shownRows && (
          <li className="font-sans text-muted-foreground">
            and {(rows.length - shownRows).toLocaleString()} more
          </li>
        )}
      </ul>
    </ConfirmDeleteDialog>
  );
}
