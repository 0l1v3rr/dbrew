import {
  PanelRightIcon,
  PlusIcon,
  RotateCwIcon,
  SearchIcon,
  SaveIcon,
  Trash2Icon,
} from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { CellInspector } from "@/components/data-grid/cell-inspector.tsx";
import { DataGrid } from "@/components/data-grid/data-grid.tsx";
import {
  applyPendingChanges,
  listPendingChanges,
  type PendingChange,
} from "@/components/data-grid/pending-changes.ts";
import type { DataGridSelection, DataRow, SortState } from "@/components/data-grid/types.ts";
import { usePendingChanges } from "@/components/data-grid/use-pending-changes.ts";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { StatusBar } from "@/components/status-bar.tsx";
import { Toggle } from "@/components/ui/toggle.tsx";
import { filterRows, generateOrders, orderColumns, sortRows } from "@/features/demo/demo-orders.ts";

const rowCount = 100_000;

type QueryResult = {
  rows: DataRow[];
  milliseconds: number;
};

function runQuery(seed: number): QueryResult {
  const start = performance.now();
  const rows = generateOrders(rowCount, seed);
  return { rows, milliseconds: Math.round(performance.now() - start) };
}

const changeVariants: Record<PendingChange["kind"], "outline" | "secondary" | "destructive"> = {
  update: "outline",
  insert: "secondary",
  delete: "destructive",
};

function describeChange(change: PendingChange): string {
  switch (change.kind) {
    case "update":
      return `${change.rowKey.slice(0, 8)}: ${Object.keys(change.values).join(", ")}`;
    case "insert":
      return "New row";
    case "delete":
      return change.rowKey.slice(0, 8);
  }
}

export function OrdersTable(): React.JSX.Element {
  const [result, setResult] = useState(() => runQuery(1));
  const [seed, setSeed] = useState(1);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<SortState>([]);
  const [selection, setSelection] = useState<DataGridSelection>({
    cell: null,
    cellCount: 0,
    rowKeys: [],
    stats: null,
  });
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [reviewOpen, setReviewOpen] = useState(false);
  const pending = usePendingChanges();
  const deferredFilter = useDeferredValue(filter);

  const rows = useMemo(
    () => sortRows(filterRows(result.rows, deferredFilter), sort),
    [result.rows, deferredFilter, sort],
  );
  const changes = useMemo(() => listPendingChanges(pending.changes), [pending.changes]);

  useEffect(() => {
    if (!loading) {
      return;
    }
    const timer = setTimeout(() => {
      setResult(runQuery(seed));
      setLoading(false);
    }, 450);
    return () => {
      clearTimeout(timer);
    };
  }, [loading, seed]);

  const refresh = (): void => {
    pending.discard();
    setSeed((current) => current + 1);
    setLoading(true);
  };

  const addRow = (): void => {
    const id = crypto.randomUUID();
    pending.insert([
      {
        key: `new-${id}`,
        values: {
          id,
          customer: "",
          email: "",
          status: "pending",
          total: "0.00",
          paid: "false",
          metadata: "{}",
          created_at: `${new Date().toISOString().slice(0, 19).replace("T", " ")}+00`,
          notes: null,
        },
      },
    ]);
  };

  const save = (): void => {
    setResult((current) => ({
      ...current,
      rows: applyPendingChanges(current.rows, pending.changes),
    }));
    pending.discard();
    setReviewOpen(false);
    toast.add({
      title: "Changes Saved",
      description: `${String(changes.length)} ${changes.length === 1 ? "change" : "changes"} applied in one transaction.`,
      type: "success",
    });
  };

  return (
    <div className="flex h-[560px] flex-col overflow-hidden rounded-lg border bg-background">
      <div className="flex items-center gap-1.5 border-b px-2 py-1.5">
        <InputGroup className="h-8 max-w-64 min-w-32">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            placeholder="Filter rows"
            aria-label="Filter rows"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
            }}
          />
        </InputGroup>
        <Separator orientation="vertical" className="mx-1 h-5" />
        <Button variant="ghost" size="sm" onClick={addRow}>
          <PlusIcon data-icon="inline-start" />
          Add Row
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="hover:text-destructive"
          disabled={selection.rowKeys.length === 0}
          onClick={() => {
            pending.remove(selection.rowKeys);
          }}
        >
          <Trash2Icon data-icon="inline-start" />
          Delete
        </Button>
        <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={refresh}>
          <RotateCwIcon />
        </Button>
        <div className="ml-auto flex items-center gap-1.5">
          {pending.count > 0 && (
            <>
              <Badge variant="outline">{pending.count} pending</Badge>
              <Button variant="ghost" size="sm" onClick={pending.discard}>
                Discard
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setReviewOpen(true);
                }}
              >
                <SaveIcon data-icon="inline-start" />
                Save Changes
              </Button>
            </>
          )}
          <Toggle
            size="sm"
            className="max-md:hidden"
            aria-label="Toggle Inspector"
            pressed={inspectorOpen}
            onPressedChange={setInspectorOpen}
          >
            <PanelRightIcon />
          </Toggle>
        </div>
      </div>
      <div className="flex min-h-0 flex-1">
        <DataGrid
          className="min-w-0 flex-1"
          columns={orderColumns}
          rows={rows}
          loading={loading}
          freezeColumns={1}
          sort={sort}
          emptyMessage="No orders match the filter."
          pendingChanges={pending.changes}
          onSortChange={setSort}
          onEdit={pending.edit}
          onDeleteRows={pending.remove}
          onRestoreRows={pending.restore}
          onSelectionChange={setSelection}
        />
        {inspectorOpen && (
          <aside className="hidden w-72 shrink-0 border-l md:block">
            <CellInspector cell={selection.cell} />
          </aside>
        )}
      </div>
      <StatusBar>
        <span>
          {rows.length.toLocaleString()} of {result.rows.length.toLocaleString()} rows
        </span>
        {selection.cellCount > 0 && (
          <span>
            {selection.cellCount.toLocaleString()} {selection.cellCount === 1 ? "cell" : "cells"}{" "}
            selected
          </span>
        )}
        {pending.count > 0 && (
          <span className="text-warning">
            {pending.count} pending {pending.count === 1 ? "change" : "changes"}
          </span>
        )}
        <span className="ml-auto">Query {result.milliseconds} ms</span>
      </StatusBar>
      <AlertDialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Save {changes.length} {changes.length === 1 ? "Change" : "Changes"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They are applied together in one transaction. If one fails, none are saved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ScrollArea className="rounded-md border [&>[data-slot=scroll-area-viewport]]:max-h-64">
            <ul className="flex flex-col divide-y">
              {changes.map((change) => (
                <li
                  key={`${change.kind}-${change.kind === "insert" ? change.row.key : change.rowKey}`}
                  className="flex items-center gap-2 px-3 py-2 text-sm"
                >
                  <Badge variant={changeVariants[change.kind]} className="w-14">
                    {change.kind}
                  </Badge>
                  <span className="truncate font-mono text-xs">{describeChange(change)}</span>
                </li>
              ))}
            </ul>
          </ScrollArea>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button onClick={save}>Save Changes</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
