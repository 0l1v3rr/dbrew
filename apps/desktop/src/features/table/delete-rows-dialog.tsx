import { useMemo } from "react";
import type { RowChange, TableColumn } from "@/bindings.gen.ts";
import { ChangePreview } from "@/components/change-preview.tsx";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog.tsx";
import { ProductionWarning } from "@/components/production-warning.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { tableChangesSql } from "@/features/table/api.ts";
import { describeKey, toDeletes } from "@/features/table/table-rows.ts";
import { useChangePreview } from "@/hooks/use-change-preview.ts";

export type DeleteRowsDialogProps = {
  open: boolean;
  connectionId: string;
  /** The id of the table. */
  table: string;
  title: string;
  production: boolean;
  columns: readonly TableColumn[];
  /** The saved rows to delete. Memoize them. */
  rowKeys: readonly string[];
  onCancel: () => void;
  onConfirm: () => void;
};

const shownRows = 5;

export function DeleteRowsDialog({
  open,
  connectionId,
  table,
  title,
  production,
  columns,
  rowKeys,
  onCancel,
  onConfirm,
}: DeleteRowsDialogProps): React.JSX.Element {
  const changes = useMemo(() => (rowKeys.length === 0 ? null : toDeletes(rowKeys)), [rowKeys]);
  const { text, error } = useChangePreview(
    (shown: RowChange[]) => tableChangesSql(connectionId, table, shown),
    changes,
  );
  const rows = rowKeys.slice(0, shownRows).map((key) => describeKey(key, columns));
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
      <ul className="flex flex-col gap-1 font-mono text-xs">
        {rows.map((row) => (
          <li key={row} className="truncate">
            {row}
          </li>
        ))}
        {rowKeys.length > shownRows && (
          <li className="font-sans text-muted-foreground">
            and {(rowKeys.length - shownRows).toLocaleString()} more
          </li>
        )}
      </ul>
      <ChangePreview text={text} error={error} fallback={<Skeleton className="h-9" />} />
    </ConfirmDeleteDialog>
  );
}
