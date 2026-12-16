import { useMemo } from "react";
import { DataGrid } from "@/components/data-grid/data-grid.tsx";
import { usePendingChanges } from "@/components/data-grid/use-pending-changes.ts";
import { generateOrders, orderColumns } from "@/features/gallery/sections/orders-data.ts";

export type TableViewProps = {
  seed: number;
};

export function TableView({ seed }: TableViewProps): React.JSX.Element {
  const rows = useMemo(() => generateOrders(500, seed), [seed]);
  const pending = usePendingChanges();

  return (
    <div className="flex h-full flex-col">
      <DataGrid
        columns={orderColumns}
        rows={rows}
        pendingChanges={pending.changes}
        freezeColumns={1}
        onEdit={pending.edit}
        onDeleteRows={pending.remove}
        onRestoreRows={pending.restore}
        className="min-h-0 flex-1"
      />
      <footer className="flex h-7 shrink-0 items-center gap-4 border-t bg-muted/30 px-3 text-xs text-muted-foreground">
        <span className="tabular-nums">{rows.length.toLocaleString()} rows</span>
        {pending.count > 0 && (
          <span className="text-warning tabular-nums">{pending.count} pending</span>
        )}
      </footer>
    </div>
  );
}
