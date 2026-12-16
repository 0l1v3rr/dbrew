import { useMemo } from "react";
import { DataGrid } from "@/components/data-grid/data-grid.tsx";
import { usePendingChanges } from "@/components/data-grid/use-pending-changes.ts";
import { StatusBar } from "@/components/status-bar.tsx";
import { generateOrders, orderColumns } from "@/features/demo/demo-orders.ts";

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
      <StatusBar>
        <span>{rows.length.toLocaleString()} rows</span>
        {pending.count > 0 && <span className="text-warning">{pending.count} pending</span>}
      </StatusBar>
    </div>
  );
}
