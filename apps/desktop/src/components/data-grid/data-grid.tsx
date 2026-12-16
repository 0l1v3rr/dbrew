import "@glideapps/glide-data-grid/dist/index.css";
import {
  CompactSelection,
  DataEditor,
  GridCellKind,
  type DataEditorRef,
  type DrawHeaderCallback,
  type EditableGridCell,
  type EditListItem,
  type GridCell,
  type GridColumn,
  type GridSelection,
  type Item,
} from "@glideapps/glide-data-grid";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { fromEditedCell, isValidCellText, toGridCell } from "@/components/data-grid/grid-cell.ts";
import { headerIconName, headerIcons } from "@/components/data-grid/header-icons.ts";
import {
  emptyPendingChanges,
  isCellEdited,
  resolveCellValue,
  type PendingChanges,
} from "@/components/data-grid/pending-changes.ts";
import type {
  CellEdit,
  DataGridColumn,
  DataGridSelection,
  DataRow,
  SortState,
} from "@/components/data-grid/types.ts";
import { useGridTheme } from "@/components/data-grid/use-grid-theme.ts";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { DataGridEmpty } from "@/components/data-grid/data-grid-empty.tsx";
import { DataGridLoading } from "@/components/data-grid/data-grid-loading.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { cn } from "@/lib/utils.ts";

export type DataGridProps = {
  columns: readonly DataGridColumn[];
  rows: readonly DataRow[];
  pendingChanges?: PendingChanges;
  loading?: boolean;
  freezeColumns?: number;
  sort?: SortState;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
  className?: string;
  onSortChange?: (sort: SortState) => void;
  onEdit?: (edits: readonly CellEdit[]) => void;
  onDeleteRows?: (rowKeys: readonly string[]) => void;
  onRestoreRows?: (rowKeys: readonly string[]) => void;
  onSelectionChange?: (selection: DataGridSelection) => void;
};

const rowHeight = 30;
const headerHeight = 32;

const defaultWidths: Record<DataGridColumn["type"], number> = {
  text: 180,
  number: 110,
  boolean: 80,
  json: 240,
  datetime: 200,
  uuid: 290,
};

const emptySelection: GridSelection = {
  columns: CompactSelection.empty(),
  rows: CompactSelection.empty(),
};

const blankCell: GridCell = {
  kind: GridCellKind.Text,
  data: "",
  displayData: "",
  allowOverlay: false,
};

function selectedRowIndexes(selection: GridSelection): number[] {
  const indexes = new Set(selection.rows.toArray());
  const range = selection.current?.range;

  if (range) {
    for (let row = range.y; row < range.y + range.height; row++) {
      indexes.add(row);
    }
  }

  return [...indexes].sort((a, b) => a - b);
}

function selectedCells(selection: GridSelection): Item[] {
  const range = selection.current?.range;

  if (!range) {
    return [];
  }

  const cells: Item[] = [];
  for (let row = range.y; row < range.y + range.height; row++) {
    for (let col = range.x; col < range.x + range.width; col++) {
      cells.push([col, row]);
    }
  }
  return cells;
}

function ensureOverlayPortal(): void {
  if (document.getElementById("portal")) {
    return;
  }
  const portal = document.createElement("div");
  portal.id = "portal";
  portal.className = "fixed top-0 left-0 z-50";
  document.body.append(portal);
}

function nextSort(sort: SortState, columnId: string): SortState {
  if (sort?.columnId !== columnId) {
    return { columnId, direction: "asc" };
  }
  return sort.direction === "asc" ? { columnId, direction: "desc" } : null;
}

export function DataGrid({
  columns,
  rows,
  pendingChanges = emptyPendingChanges,
  loading = false,
  freezeColumns = 0,
  sort = null,
  emptyMessage = "There are no rows to show.",
  emptyAction,
  className,
  onSortChange,
  onEdit,
  onDeleteRows,
  onRestoreRows,
  onSelectionChange,
}: DataGridProps): React.JSX.Element {
  const gridTheme = useGridTheme();
  const editorRef = useRef<DataEditorRef>(null);
  const [selection, setSelection] = useState<GridSelection>(emptySelection);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const editable = onEdit !== undefined;

  const displayRows = useMemo(
    () => (pendingChanges.inserted.length === 0 ? rows : [...rows, ...pendingChanges.inserted]),
    [rows, pendingChanges.inserted],
  );
  const insertedKeys = useMemo(
    () => new Set(pendingChanges.inserted.map((row) => row.key)),
    [pendingChanges.inserted],
  );

  const gridColumns = useMemo<GridColumn[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        title: column.title,
        width: widths[column.id] ?? column.width ?? defaultWidths[column.type],
        icon: headerIconName(column.primaryKey ? "primaryKey" : column.type),
      })),
    [columns, widths],
  );

  const getCellContent = useCallback(
    ([col, row]: Item): GridCell => {
      const column = columns[col];
      const dataRow = displayRows[row];

      if (!column || !dataRow) {
        return blankCell;
      }

      return toGridCell(resolveCellValue(pendingChanges, dataRow, column.id), column, {
        editable: editable && !pendingChanges.deleted.has(dataRow.key),
        edited: isCellEdited(pendingChanges, dataRow.key, column.id),
        styles: gridTheme.cells,
      });
    },
    [columns, displayRows, pendingChanges, editable, gridTheme],
  );

  const getRowThemeOverride = useCallback(
    (row: number) => {
      const key = displayRows[row]?.key;
      if (key === undefined) {
        return undefined;
      }
      if (insertedKeys.has(key)) {
        return gridTheme.rows.inserted;
      }
      if (pendingChanges.deleted.has(key)) {
        return gridTheme.rows.deleted;
      }
      return undefined;
    },
    [displayRows, insertedKeys, pendingChanges.deleted, gridTheme],
  );

  const toEdit = useCallback(
    ([col, row]: Item, value: EditableGridCell | null): CellEdit | undefined => {
      const column = columns[col];
      const dataRow = displayRows[row];
      if (!column || !dataRow) {
        return undefined;
      }
      const next = value === null ? null : fromEditedCell(value, column);
      if (next === undefined) {
        return undefined;
      }
      return {
        rowKey: dataRow.key,
        columnId: column.id,
        value: next,
        original: dataRow.values[column.id] ?? null,
      };
    },
    [columns, displayRows],
  );

  const onCellsEdited = useCallback(
    (items: readonly EditListItem[]) => {
      const edits = items
        .map((item) => toEdit(item.location, item.value))
        .filter((edit) => edit !== undefined);
      if (edits.length > 0) {
        onEdit?.(edits);
      }
      return true;
    },
    [toEdit, onEdit],
  );

  const setNull = useCallback(() => {
    const edits = selectedCells(selection)
      .map((cell) => toEdit(cell, null))
      .filter((edit) => edit !== undefined);
    if (edits.length > 0) {
      onEdit?.(edits);
    }
  }, [selection, toEdit, onEdit]);

  const selectedRowKeys = useMemo(
    () =>
      selectedRowIndexes(selection)
        .map((index) => displayRows[index]?.key)
        .filter((key) => key !== undefined),
    [selection, displayRows],
  );

  const activeCell = useMemo(() => {
    const cell = selection.current?.cell;
    const column = cell ? columns[cell[0]] : undefined;
    const row = cell ? displayRows[cell[1]] : undefined;
    if (!column || !row) {
      return null;
    }
    return { row, column, value: resolveCellValue(pendingChanges, row, column.id) };
  }, [selection, columns, displayRows, pendingChanges]);

  const emitSelection = useEffectEvent((next: DataGridSelection) => {
    onSelectionChange?.(next);
  });

  useEffect(() => {
    const range = selection.current?.range;
    emitSelection({
      cell: activeCell,
      cellCount: range
        ? range.width * range.height
        : selection.rows.length * columns.length + selection.columns.length * displayRows.length,
      rowKeys: selectedRowKeys,
    });
  }, [activeCell, selection, selectedRowKeys, columns.length, displayRows.length]);

  useEffect(ensureOverlayPortal, []);

  const insertedCount = pendingChanges.inserted.length;
  const previousInserted = useRef(insertedCount);
  useEffect(() => {
    if (insertedCount > previousInserted.current) {
      editorRef.current?.scrollTo(0, displayRows.length - 1);
    }
    previousInserted.current = insertedCount;
  }, [insertedCount, displayRows.length]);

  const onDelete = useCallback(
    (current: GridSelection) => {
      if (current.rows.length > 0) {
        onDeleteRows?.(selectedRowKeys);
      } else if (editable) {
        setNull();
      }
      return false;
    },
    [onDeleteRows, selectedRowKeys, editable, setNull],
  );

  const drawHeader = useCallback<DrawHeaderCallback>(
    ({ ctx, column, rect, theme }, drawContent) => {
      drawContent();
      if (!sort || column.id !== sort.columnId) {
        return;
      }
      const x = rect.x + rect.width - 14;
      const y = rect.y + rect.height / 2;
      const tip = sort.direction === "asc" ? -2.5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 3.5, y - tip);
      ctx.lineTo(x, y + tip);
      ctx.lineTo(x + 3.5, y - tip);
      ctx.strokeStyle = theme.accentColor;
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    },
    [sort],
  );

  const onHeaderClicked = useCallback(
    (col: number) => {
      const column = columns[col];
      if (column && onSortChange) {
        onSortChange(nextSort(sort, column.id));
      }
    },
    [columns, sort, onSortChange],
  );

  const validateCell = useCallback(
    ([col]: Item, value: EditableGridCell) => {
      const column = columns[col];
      if (!column || value.kind !== GridCellKind.Text) {
        return true;
      }
      return isValidCellText(value.data, column);
    },
    [columns],
  );

  if (loading) {
    return (
      <DataGridLoading
        columns={columns}
        widthOf={(column) => widths[column.id] ?? column.width ?? defaultWidths[column.type]}
        className={className}
      />
    );
  }

  const allDeleted =
    selectedRowKeys.length > 0 && selectedRowKeys.every((key) => pendingChanges.deleted.has(key));
  const activeColumn = activeCell?.column;

  return (
    <ContextMenu>
      <ContextMenuTrigger className={cn("relative min-h-0 overflow-hidden", className)}>
        <DataEditor
          ref={editorRef}
          width="100%"
          height="100%"
          columns={gridColumns}
          rows={displayRows.length}
          getCellContent={getCellContent}
          getRowThemeOverride={getRowThemeOverride}
          theme={gridTheme.theme}
          headerIcons={headerIcons}
          drawHeader={drawHeader}
          rowHeight={rowHeight}
          headerHeight={headerHeight}
          rowMarkers="clickable-number"
          freezeColumns={freezeColumns}
          gridSelection={selection}
          onGridSelectionChange={setSelection}
          getCellsForSelection
          onPaste={editable}
          onCellsEdited={onCellsEdited}
          validateCell={validateCell}
          onDelete={onDelete}
          fillHandle={editable}
          keybindings={{ search: true }}
          cellActivationBehavior="double-click"
          onHeaderClicked={onHeaderClicked}
          onColumnResize={(column, size) => {
            if (column.id !== undefined) {
              const id = column.id;
              setWidths((current) => ({ ...current, [id]: size }));
            }
          }}
          smoothScrollX
          smoothScrollY
        />
        {displayRows.length === 0 && <DataGridEmpty message={emptyMessage} action={emptyAction} />}
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-48">
        <ContextMenuGroup>
          <ContextMenuItem
            disabled={!selection.current}
            onClick={() => void editorRef.current?.emit("copy")}
          >
            Copy
            <ContextMenuShortcut>
              <Shortcut keys={["mod", "c"]} />
            </ContextMenuShortcut>
          </ContextMenuItem>
          {editable && (
            <ContextMenuItem
              disabled={!selection.current}
              onClick={() => void editorRef.current?.emit("paste")}
            >
              Paste
              <ContextMenuShortcut>
                <Shortcut keys={["mod", "v"]} />
              </ContextMenuShortcut>
            </ContextMenuItem>
          )}
          <ContextMenuItem
            disabled={!activeColumn}
            onClick={() => {
              if (activeColumn) {
                void navigator.clipboard.writeText(activeColumn.title);
              }
            }}
          >
            Copy Column Name
          </ContextMenuItem>
        </ContextMenuGroup>
        {editable && (
          <>
            <ContextMenuSeparator />
            <ContextMenuGroup>
              <ContextMenuItem disabled={!selection.current} onClick={setNull}>
                Set NULL
                <ContextMenuShortcut>
                  <Shortcut keys={["Del"]} />
                </ContextMenuShortcut>
              </ContextMenuItem>
              {allDeleted ? (
                <ContextMenuItem onClick={() => onRestoreRows?.(selectedRowKeys)}>
                  Restore Row
                </ContextMenuItem>
              ) : (
                <ContextMenuItem
                  variant="destructive"
                  disabled={selectedRowKeys.length === 0}
                  onClick={() => onDeleteRows?.(selectedRowKeys)}
                >
                  {selectedRowKeys.length > 1
                    ? `Delete ${selectedRowKeys.length.toLocaleString()} Rows`
                    : "Delete Row"}
                </ContextMenuItem>
              )}
            </ContextMenuGroup>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
