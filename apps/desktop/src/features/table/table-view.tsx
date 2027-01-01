import { PlusIcon, UnplugIcon } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import type { RowChange, TableColumn, TableSort } from "@/bindings.gen.ts";
import { DataGrid } from "@/components/data-grid/data-grid.tsx";
import type { SelectionStats } from "@/components/data-grid/selection-stats.ts";
import { resolveCellValue } from "@/components/data-grid/pending-changes.ts";
import type { DataGridCell, SortState } from "@/components/data-grid/types.ts";
import { usePendingChanges } from "@/components/data-grid/use-pending-changes.ts";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { NotConnected } from "@/features/connections/not-connected.tsx";
import { type Connection, connectionName } from "@/features/connections/types.ts";
import { usePreferences } from "@/features/settings/use-preferences.ts";
import { loadTableStructure } from "@/features/structure/api.ts";
import { saveTable } from "@/features/table/api.ts";
import { DeleteRowsDialog } from "@/features/table/delete-rows-dialog.tsx";
import { referencedRow } from "@/features/table/referenced-row.ts";
import { ReviewChangesDialog } from "@/features/table/review-changes-dialog.tsx";
import {
  reconcileColumnSettings,
  shownColumns,
  toGridColumn,
  type ColumnSetting,
} from "@/features/table/table-columns.ts";
import { TableColumnsMenu } from "@/features/table/table-columns-menu.tsx";
import { TableError } from "@/features/table/table-error.tsx";
import { TableFilterBar } from "@/features/table/table-filter-bar.tsx";
import { TableFooter } from "@/features/table/table-footer.tsx";
import {
  addCondition,
  copyRows,
  describeRows,
  emptyRow,
  isNewRow,
  toDeletes,
  toRowChanges,
  valueCondition,
} from "@/features/table/table-rows.ts";
import { TableSortMenu } from "@/features/table/table-sort-menu.tsx";
import { useAutoRefresh } from "@/features/table/use-auto-refresh.ts";
import { useRowCounts } from "@/features/table/use-row-counts.ts";
import { useTableData } from "@/features/table/use-table-data.ts";
import { useHotkey } from "@/hooks/use-hotkey.ts";
import { errorMessage } from "@/lib/error-message.ts";

/** A filter the tab was opened with. Every one that comes is a new object, also with the same text. */
export type TableFilter = { filter: string };

export type TableViewProps = {
  connection: Connection;
  table: string;
  title: string;
  active: boolean;
  openFilter?: TableFilter;
  onConnect: () => void;
  onRefreshConnection: () => void;
  onPendingCountChange: (count: number) => void;
  onOpenTable: (table: { id: string; label: string }, filter: string) => void;
};

const noColumns: readonly TableColumn[] = [];
const noKeys: readonly string[] = [];

export function TableView({
  connection,
  table,
  title,
  active,
  openFilter,
  onConnect,
  onRefreshConnection,
  onPendingCountChange,
  onOpenTable,
}: TableViewProps): React.JSX.Element {
  const { rowLimit, fontSize } = usePreferences();
  const { status } = connection;
  const data = useTableData(
    connection.id,
    table,
    { limit: rowLimit, filter: openFilter?.filter ?? "" },
    status === "connected",
  );
  const pending = usePendingChanges();
  const counts = useRowCounts(connection.id);
  const reportPendingCount = useEffectEvent(onPendingCountChange);
  const [settings, setSettings] = useState<ColumnSetting[] | null>(null);
  const [draft, setDraft] = useState(openFilter?.filter ?? "");
  const [appliedFilter, setAppliedFilter] = useState(openFilter);
  const [selectedKeys, setSelectedKeys] = useState<readonly string[]>(noKeys);
  const [stats, setStats] = useState<SelectionStats | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<RowChange[] | null>(null);
  const [deleting, setDeleting] = useState({ open: false, rowKeys: noKeys });
  const [refreshSeconds, setRefreshSeconds] = useState(0);

  if (openFilter !== appliedFilter) {
    setAppliedFilter(openFilter);
    if (openFilter) {
      setDraft(openFilter.filter);
      data.run({ filter: openFilter.filter, offset: 0 });
    }
  }

  const { page, request, rows } = data;
  const tableColumns = page?.columns ?? noColumns;
  const editable = page !== null && page.readOnly === null;
  const production = connection.environment === "production";
  const loading = data.loading || status === "connecting";

  useAutoRefresh(
    refreshSeconds,
    status === "connected" && !loading && !saving && pending.count === 0,
    data.reload,
  );

  const columnSettings = useMemo(
    () => reconcileColumnSettings(settings, tableColumns),
    [settings, tableColumns],
  );

  const grid = useMemo(() => {
    const loaded = new Set(data.columns);
    const shown = shownColumns(columnSettings).filter((setting) => loaded.has(setting.id));
    return {
      columns: shown.flatMap((setting) => {
        const column = tableColumns.find((entry) => entry.name === setting.id);
        return column ? [toGridColumn(column)] : [];
      }),
      pinned: shown.filter((setting) => setting.pinned).length,
    };
  }, [columnSettings, tableColumns, data.columns]);

  const sort = useMemo<SortState>(
    () =>
      request.sort.map((entry) => ({
        columnId: entry.column,
        direction: entry.descending ? "desc" : "asc",
      })),
    [request.sort],
  );

  const applyFilter = (filter: string): void => {
    data.run({ filter: filter.trim(), offset: 0 });
  };

  const applySort = (next: TableSort[]): void => {
    data.run({ sort: next, offset: 0 });
  };

  const applyColumns = (next: ColumnSetting[]): void => {
    setSettings(next);
    data.run({ columns: shownColumns(next).map((setting) => setting.id) });
  };

  const reload = (): void => {
    setFailure(null);
    counts.clear();
    if (status === "connected") {
      data.reload();
      onRefreshConnection();
    } else {
      onConnect();
    }
  };

  const saveChanges = async (changes: RowChange[]): Promise<void> => {
    await saveTable(connection.id, table, changes);
    pending.discard();
    counts.clear();
    data.reload();
    toast.add({
      title: "Changes Saved",
      description: `${String(changes.length)} ${changes.length === 1 ? "change was" : "changes were"} saved in one transaction.`,
      type: "success",
    });
  };

  const review = (): void => {
    const changes = toRowChanges(pending.changes, tableColumns);
    if (changes.length > 0 && !saving && reviewing === null) {
      setFailure(null);
      setReviewing(changes);
    }
  };

  const save = async (): Promise<void> => {
    if (production) {
      review();
      return;
    }
    const changes = toRowChanges(pending.changes, tableColumns);
    if (changes.length === 0 || saving || reviewing !== null) {
      return;
    }
    setSaving(true);
    setFailure(null);
    try {
      await saveChanges(changes);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const savedKeys = useMemo(
    () => deleting.rowKeys.filter((key) => !isNewRow(key)),
    [deleting.rowKeys],
  );

  const requestDelete = (rowKeys: readonly string[]): void => {
    if (rowKeys.every(isNewRow)) {
      pending.forget(rowKeys);
    } else {
      setDeleting({ open: true, rowKeys });
    }
  };

  const deleteRows = async (): Promise<void> => {
    const { rowKeys } = deleting;
    setDeleting({ open: false, rowKeys });
    setFailure(null);
    try {
      await saveTable(connection.id, table, toDeletes(savedKeys));
      pending.forget(rowKeys);
      counts.clear();
      data.reload();
      toast.add({
        title:
          savedKeys.length === 1
            ? "Row Deleted"
            : `${savedKeys.length.toLocaleString()} Rows Deleted`,
        type: "success",
      });
    } catch (error) {
      setFailure(errorMessage(error));
    }
  };

  const addRow = (): void => {
    pending.insert([emptyRow(grid.columns.map((column) => column.id))]);
  };

  const duplicate = (rowKeys: readonly string[]): void => {
    pending.insert(copyRows(rows, pending.changes, rowKeys, tableColumns));
  };

  const filterByCell = (cell: DataGridCell): void => {
    const column = tableColumns.find((entry) => entry.name === cell.column.id);
    if (column) {
      const filter = addCondition(request.filter, valueCondition(column, cell.value));
      setDraft(filter);
      applyFilter(filter);
    }
  };

  const openReference = (cell: DataGridCell): void => {
    const fail = (description: string): void => {
      toast.add({ title: "Could not open the row", description, type: "error" });
    };
    const values = Object.fromEntries(
      data.columns.map((name) => [name, resolveCellValue(pending.changes, cell.row, name)]),
    );
    loadTableStructure(connection.id, table).then(
      ({ foreignKeys }) => {
        const found = referencedRow(foreignKeys, cell.column.id, values, connection.schema);
        if ("problem" in found) {
          fail(found.problem);
        } else {
          onOpenTable(found.table, found.filter);
        }
      },
      (error: unknown) => {
        fail(errorMessage(error));
      },
    );
  };

  useEffect(() => {
    reportPendingCount(pending.count);
  }, [pending.count]);
  useEffect(
    () => () => {
      reportPendingCount(0);
    },
    [],
  );

  useHotkey({ key: "s", mod: true }, () => {
    if (active && editable) {
      void save();
    }
  });
  useHotkey({ key: "r", mod: true }, () => {
    if (active) {
      reload();
    }
  });

  if (status === "disconnected" || status === "failed") {
    return (
      <NotConnected
        message={connection.error ?? `Connect to ${connectionName(connection)} to load ${title}.`}
        onConnect={onConnect}
      />
    );
  }

  if (page === null && data.error !== null) {
    return (
      <Empty className="h-full">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UnplugIcon />
          </EmptyMedia>
          <EmptyTitle>Could Not Load {title}</EmptyTitle>
          <EmptyDescription className="font-mono text-xs break-words">
            {data.error}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button size="sm" variant="outline" disabled={loading} onClick={reload}>
            {loading && <Spinner data-icon="inline-start" />}
            Try Again
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  const error = failure ?? data.error;
  const filtered = request.filter !== "";
  const count = counts.get(table, request.filter);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <TableFilterBar
        draft={draft}
        applied={request.filter}
        columns={tableColumns}
        fontSize={fontSize}
        onDraftChange={setDraft}
        onApply={applyFilter}
      >
        <TableColumnsMenu
          columns={tableColumns}
          settings={columnSettings}
          disabled={page === null}
          onApply={applyColumns}
        />
        <TableSortMenu
          columns={tableColumns}
          sort={request.sort}
          disabled={page === null}
          onApply={applySort}
        />
      </TableFilterBar>
      {error !== null && (
        <TableError
          title={failure === null ? "Query Failed" : "Could Not Save"}
          message={error}
          onDismiss={
            failure === null
              ? undefined
              : () => {
                  setFailure(null);
                }
          }
        />
      )}
      <DataGrid
        className="min-h-0 flex-1"
        columns={grid.columns}
        rows={rows}
        loading={page === null}
        pendingChanges={pending.changes}
        freezeColumns={grid.pinned}
        firstRowNumber={request.offset + 1}
        sort={sort}
        fontSize={fontSize}
        emptyMessage={filtered ? "No rows match the filter." : "This table has no rows."}
        emptyAction={
          filtered ? (
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                setDraft("");
                applyFilter("");
              }}
            >
              Clear Filter
            </Button>
          ) : editable ? (
            <Button size="xs" variant="outline" onClick={addRow}>
              <PlusIcon data-icon="inline-start" />
              Add Row
            </Button>
          ) : undefined
        }
        onSortChange={(next) => {
          applySort(
            next.map((entry) => ({
              column: entry.columnId,
              descending: entry.direction === "desc",
            })),
          );
        }}
        onEdit={editable ? pending.edit : undefined}
        onDeleteRows={editable ? requestDelete : undefined}
        onDuplicateRows={editable ? duplicate : undefined}
        onFilterByCell={filterByCell}
        onOpenReference={openReference}
        onPinColumn={(columnId, pinned) => {
          setSettings(
            columnSettings.map((setting) =>
              setting.id === columnId ? { ...setting, pinned } : setting,
            ),
          );
        }}
        onHideColumn={(columnId) => {
          const next = columnSettings.map((setting) =>
            setting.id === columnId ? { ...setting, visible: false } : setting,
          );
          if (next.some((setting) => setting.visible)) {
            applyColumns(next);
          }
        }}
        onSelectionChange={(selection) => {
          setSelectedKeys(selection.rowKeys);
          setStats(selection.stats);
        }}
      />
      <TableFooter
        loading={loading}
        saving={saving}
        pendingCount={pending.count}
        selectedCount={selectedKeys.length}
        stats={stats}
        readOnly={page?.readOnly ?? null}
        production={production}
        rows={
          page === null
            ? ""
            : describeRows({
                offset: request.offset,
                count: rows.length,
                hasMore: page.hasMore,
                estimatedRows: page.estimatedRows,
                counted: count && "rows" in count ? count.rows : null,
                filtered,
              })
        }
        counting={count !== undefined && "runId" in count}
        countable={page?.hasMore === true}
        milliseconds={data.milliseconds}
        limit={request.limit}
        refreshSeconds={refreshSeconds}
        hasPrevious={request.offset > 0}
        hasNext={page?.hasMore === true}
        onReload={reload}
        onCountRows={() => {
          counts.start(table, request.filter);
        }}
        onStopCounting={() => {
          counts.stop(table, request.filter);
        }}
        onSave={() => void save()}
        onReview={review}
        onCancel={pending.discard}
        onAddRow={addRow}
        onDuplicate={() => {
          duplicate(selectedKeys);
        }}
        onDelete={() => {
          requestDelete(selectedKeys);
        }}
        onRefreshSecondsChange={setRefreshSeconds}
        onLimitChange={(limit) => {
          data.run({ limit, offset: 0 });
        }}
        onPrevious={() => {
          data.run({ offset: Math.max(0, request.offset - request.limit) });
        }}
        onNext={() => {
          data.run({ offset: request.offset + request.limit });
        }}
      />
      <DeleteRowsDialog
        open={deleting.open}
        connectionId={connection.id}
        table={table}
        title={title}
        production={production}
        rowKeys={savedKeys}
        onCancel={() => {
          setDeleting((current) => ({ ...current, open: false }));
        }}
        onConfirm={() => void deleteRows()}
      />
      {reviewing && (
        <ReviewChangesDialog
          connectionId={connection.id}
          table={table}
          title={title}
          production={production}
          changes={reviewing}
          onSave={saveChanges}
          onClose={() => {
            setReviewing(null);
          }}
        />
      )}
    </div>
  );
}
