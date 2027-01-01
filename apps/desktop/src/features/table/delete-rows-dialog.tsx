import { useMemo } from "react";
import type { RowChange } from "@/bindings.gen.ts";
import { ChangePreview } from "@/components/change-preview.tsx";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog.tsx";
import { ProductionWarning } from "@/components/production-warning.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { tableChangesSql } from "@/features/table/api.ts";
import { toDeletes } from "@/features/table/table-rows.ts";
import { useChangePreview } from "@/hooks/use-change-preview.ts";

export type DeleteRowsDialogProps = {
  open: boolean;
  connectionId: string;
  /** The id of the table. */
  table: string;
  title: string;
  production: boolean;
  /** The saved rows to delete. Memoize them. */
  rowKeys: readonly string[];
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteRowsDialog({
  open,
  connectionId,
  table,
  title,
  production,
  rowKeys,
  onCancel,
  onConfirm,
}: DeleteRowsDialogProps): React.JSX.Element {
  const changes = useMemo(() => (rowKeys.length === 0 ? null : toDeletes(rowKeys)), [rowKeys]);
  const { text, error } = useChangePreview(
    (shown: RowChange[]) => tableChangesSql(connectionId, table, shown),
    changes,
  );
  const count = rowKeys.length === 1 ? "1 row" : `${rowKeys.length.toLocaleString()} rows`;

  return (
    <ConfirmDeleteDialog
      open={open}
      title={rowKeys.length === 1 ? "Delete Row" : `Delete ${rowKeys.length.toLocaleString()} Rows`}
      description={
        <>
          {`${count} will be deleted from ${title} right away, without waiting for Save.`}
          {production && <ProductionWarning />}
        </>
      }
      confirmText={title}
      disabled={text === null}
      actionLabel={rowKeys.length === 1 ? "Delete Row" : "Delete Rows"}
      onOpenChange={(next) => {
        if (!next) {
          onCancel();
        }
      }}
      onConfirm={onConfirm}
    >
      <ChangePreview text={text} error={error} fallback={<Skeleton className="h-9" />} />
    </ConfirmDeleteDialog>
  );
}
