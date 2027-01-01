import "@glideapps/glide-data-grid/dist/index.css";
import {
  CompactSelection,
  DataEditor,
  GridCellKind,
  type DataEditorRef,
  type DrawCellCallback,
  type DrawHeaderCallback,
  type EditableGridCell,
  type EditListItem,
  type GridCell,
  type GridColumn,
  type GridSelection,
  type Item,
  type ProvideEditorCallback,
} from "@glideapps/glide-data-grid";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { CellEditor } from "@/components/data-grid/cell-editor.tsx";
import { CellMenu } from "@/components/data-grid/cell-menu.tsx";
import { fromClipboardText, toClipboardText } from "@/components/data-grid/clipboard-text.ts";
import { headerIconName, headerIcons } from "@/components/data-grid/column-icons.ts";
import { DataGridEmpty } from "@/components/data-grid/data-grid-empty.tsx";
import { DataGridLoading } from "@/components/data-grid/data-grid-loading.tsx";
import { EditedCellContext, hasCellEditor } from "@/components/data-grid/edited-cell.ts";
import { fromCellText, isValidCellText, toGridCell } from "@/components/data-grid/grid-cell.ts";
import { defaultFontSize } from "@/components/data-grid/grid-theme.ts";
import { HeaderMenu } from "@/components/data-grid/header-menu.tsx";
import { JsonCellDialog } from "@/components/data-grid/json-cell-dialog.tsx";
import {
  arrangeRows,
  emptyPendingChanges,
  isCellEdited,
  resolveCellValue,
  type PendingChanges,
} from "@/components/data-grid/pending-changes.ts";
import { PixelSnap } from "@/components/data-grid/pixel-snap.tsx";
import { drawReferenceLink, isOnReferenceLink } from "@/components/data-grid/reference-link.ts";
import { RowMenu } from "@/components/data-grid/row-menu.tsx";
import { selectionStats, type StatsCell } from "@/components/data-grid/selection-stats.ts";
import type {
  CellEdit,
  CellValue,
  DataGridCell,
  DataGridColumn,
  DataGridSelection,
  DataRow,
  SortState,
} from "@/components/data-grid/types.ts";
import { useGridTheme } from "@/components/data-grid/use-grid-theme.ts";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { errorMessage } from "@/lib/error-message.ts";
import { cn } from "@/lib/utils.ts";

export type DataGridProps = {
  columns: readonly DataGridColumn[];
  rows: readonly DataRow[];
  pendingChanges?: PendingChanges;
  loading?: boolean;
  freezeColumns?: number;
  firstRowNumber?: number;
  sort?: SortState;
  fontSize?: number;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
  className?: string;
  onSortChange?: (sort: SortState) => void;
  onEdit?: (edits: readonly CellEdit[]) => void;
  onDeleteRows?: (rowKeys: readonly string[]) => void;
  onRestoreRows?: (rowKeys: readonly string[]) => void;
  onDuplicateRows?: (rowKeys: readonly string[]) => void;
  onFilterByCell?: (cell: DataGridCell) => void;
  /** Opens the row a foreign key points to. Without it the cells show no arrow. */
  onOpenReference?: (cell: DataGridCell) => void;
  onPinColumn?: (columnId: string, pinned: boolean) => void;
  onHideColumn?: (columnId: string) => void;
  onSelectionChange?: (selection: DataGridSelection) => void;
};

type MenuTarget = { kind: "cell" } | { kind: "rows" } | { kind: "header"; index: number };

type Block = {
  columns: readonly number[];
  rows: readonly number[];
};

const defaultWidths: Record<DataGridColumn["type"], number> = {
  text: 180,
  number: 110,
  boolean: 80,
  json: 240,
  datetime: 200,
  uuid: 290,
};

const emptySort: SortState = [];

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

const userAgent = navigator.userAgent;
const isWebKit = userAgent.includes("AppleWebKit") && !/Chrome|Chromium|Edg\//.test(userAgent);

function sequence(start: number, length: number): number[] {
  return Array.from({ length }, (_, index) => start + index);
}

function selectedBlock(
  selection: GridSelection,
  columnCount: number,
  rowCount: number,
): Block | null {
  const range = selection.current?.range;

  if (range) {
    return { columns: sequence(range.x, range.width), rows: sequence(range.y, range.height) };
  }
  if (selection.rows.length > 0) {
    return { columns: sequence(0, columnCount), rows: selection.rows.toArray() };
  }
  if (selection.columns.length > 0) {
    return { columns: selection.columns.toArray(), rows: sequence(0, rowCount) };
  }
  return null;
}

function cellSelection(col: number, row: number): GridSelection {
  return {
    ...emptySelection,
    current: { cell: [col, row], range: { x: col, y: row, width: 1, height: 1 }, rangeStack: [] },
  };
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

function writeClipboard(text: string | null): void {
  if (text === null) {
    return;
  }
  navigator.clipboard.writeText(text).catch((error: unknown) => {
    toast.add({ title: "Could not copy", description: errorMessage(error), type: "error" });
  });
}

export function DataGrid({
  columns,
  rows,
  pendingChanges = emptyPendingChanges,
  loading = false,
  freezeColumns = 0,
  firstRowNumber = 1,
  sort = emptySort,
  fontSize = defaultFontSize,
  emptyMessage = "There are no rows to show.",
  emptyAction,
  className,
  onSortChange,
  onEdit,
  onDeleteRows,
  onRestoreRows,
  onDuplicateRows,
  onFilterByCell,
  onOpenReference,
  onPinColumn,
  onHideColumn,
  onSelectionChange,
}: DataGridProps): React.JSX.Element {
  const gridTheme = useGridTheme(fontSize);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<DataEditorRef>(null);
  const menuTargeted = useRef(false);
  const keepSelection = useRef(false);
  const [selection, setSelection] = useState<GridSelection>(emptySelection);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const [menu, setMenu] = useState<MenuTarget | null>(null);
  const [overLink, setOverLink] = useState(false);
  const [jsonCell, setJsonCell] = useState<DataGridCell | null>(null);
  const [revealed, setRevealed] = useState<Item | null>(null);
  const [shown, setShown] = useState({ columns, rows, inserted: pendingChanges.inserted });
  const editable = onEdit !== undefined;
  const rowHeight = Math.round(fontSize * 2.3);

  const displayRows = useMemo(
    () => arrangeRows(rows, pendingChanges.inserted),
    [rows, pendingChanges.inserted],
  );
  const insertedKeys = useMemo(
    () => new Set(pendingChanges.inserted.map((row) => row.key)),
    [pendingChanges.inserted],
  );

  if (shown.columns !== columns || shown.rows !== rows) {
    setShown({ columns, rows, inserted: pendingChanges.inserted });
    setSelection(emptySelection);
  } else if (shown.inserted !== pendingChanges.inserted) {
    setShown({ columns, rows, inserted: pendingChanges.inserted });
    const known = new Set(shown.inserted.map((row) => row.key));
    const added = pendingChanges.inserted.find((row) => !known.has(row.key));
    const rowIndex = added ? displayRows.findIndex((row) => row.key === added.key) : -1;

    if (rowIndex !== -1) {
      const col = Math.max(
        0,
        columns.findIndex((column) => !column.readOnly),
      );
      setSelection(cellSelection(col, rowIndex));
      setRevealed([col, rowIndex]);
    }
  }

  const gridColumns = useMemo<GridColumn[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        title: column.title,
        width: widths[column.id] ?? column.width ?? defaultWidths[column.type],
        icon: headerIconName(column),
        themeOverride: column.primaryKey
          ? gridTheme.keys.primary
          : column.foreignKey
            ? gridTheme.keys.foreign
            : undefined,
      })),
    [columns, widths, gridTheme],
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
        inserted: insertedKeys.has(dataRow.key),
        styles: gridTheme.cells,
      });
    },
    [columns, displayRows, pendingChanges, editable, insertedKeys, gridTheme],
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
    ([col, row]: Item, value: CellValue): CellEdit | undefined => {
      const column = columns[col];
      const dataRow = displayRows[row];
      if (!column || !dataRow || column.readOnly || pendingChanges.deleted.has(dataRow.key)) {
        return undefined;
      }
      return {
        rowKey: dataRow.key,
        columnId: column.id,
        value,
        original: dataRow.values[column.id] ?? null,
      };
    },
    [columns, displayRows, pendingChanges.deleted],
  );

  const applyEdits = useCallback(
    (cells: readonly [Item, CellValue][]) => {
      const edits = cells
        .map(([location, value]) => toEdit(location, value))
        .filter((edit) => edit !== undefined);
      if (edits.length > 0) {
        onEdit?.(edits);
      }
    },
    [toEdit, onEdit],
  );

  const onCellsEdited = useCallback(
    (items: readonly EditListItem[]) => {
      applyEdits(
        items.flatMap(({ location, value }): [Item, CellValue][] => {
          const column = columns[location[0]];
          return column && value.kind === GridCellKind.Text
            ? [[location, fromCellText(value.data, column)]]
            : [];
        }),
      );
      return true;
    },
    [applyEdits, columns],
  );

  const range = selection.current?.range;

  const setNull = useCallback(() => {
    if (range) {
      applyEdits(
        sequence(range.y, range.height).flatMap((row) =>
          sequence(range.x, range.width).map((col): [Item, CellValue] => [[col, row], null]),
        ),
      );
    }
  }, [range, applyEdits]);

  const selectedCells = useMemo((): StatsCell[][] | null => {
    const block = selectedBlock(selection, columns.length, displayRows.length);
    if (!block) {
      return null;
    }
    return block.rows.flatMap((rowIndex) => {
      const row = displayRows[rowIndex];
      return row
        ? [
            block.columns.flatMap((col) => {
              const column = columns[col];
              return column
                ? [{ type: column.type, value: resolveCellValue(pendingChanges, row, column.id) }]
                : [];
            }),
          ]
        : [];
    });
  }, [selection, columns, displayRows, pendingChanges]);

  const copyText = useCallback(
    (): string | null =>
      selectedCells && toClipboardText(selectedCells.map((row) => row.map((cell) => cell.value))),
    [selectedCells],
  );

  const paste = useCallback(
    (text: string) => {
      const values = fromClipboardText(text);
      const single = values.length === 1 && values[0]?.length === 1 ? values[0][0] : undefined;

      if (!range || values.length === 0) {
        return;
      }

      const target =
        single === undefined
          ? values.flatMap((cells, rowOffset) =>
              cells.map((value, colOffset): [Item, string] => [
                [range.x + colOffset, range.y + rowOffset],
                value,
              ]),
            )
          : sequence(range.y, range.height).flatMap((row) =>
              sequence(range.x, range.width).map((col): [Item, string] => [[col, row], single]),
            );

      applyEdits(
        target.flatMap(([location, value]): [Item, CellValue][] => {
          const column = columns[location[0]];
          return column ? [[location, fromCellText(value, column)]] : [];
        }),
      );
    },
    [range, applyEdits, columns],
  );

  const pasteFromClipboard = (): void => {
    navigator.clipboard.readText().then(paste, (error: unknown) => {
      toast.add({
        title: "Could not read the clipboard",
        description: errorMessage(error),
        type: "error",
      });
    });
  };

  const onClipboard = useEffectEvent((event: ClipboardEvent) => {
    const focused = document.activeElement;
    if (
      !wrapperRef.current?.contains(focused) ||
      focused instanceof HTMLInputElement ||
      focused instanceof HTMLTextAreaElement
    ) {
      return;
    }

    if (event.type === "paste") {
      if (editable) {
        event.preventDefault();
        paste(event.clipboardData?.getData("text/plain") ?? "");
      }
      return;
    }

    const text = copyText();
    if (text === null) {
      return;
    }
    event.preventDefault();
    event.clipboardData?.setData("text/plain", text);
    if (event.type === "cut" && editable) {
      setNull();
    }
  });

  useEffect(() => {
    const listener = (event: ClipboardEvent): void => {
      onClipboard(event);
    };
    window.addEventListener("copy", listener);
    window.addEventListener("cut", listener);
    window.addEventListener("paste", listener);
    return () => {
      window.removeEventListener("copy", listener);
      window.removeEventListener("cut", listener);
      window.removeEventListener("paste", listener);
    };
  }, []);

  const selectedRowKeys = useMemo(
    () =>
      selection.rows
        .toArray()
        .map((index) => displayRows[index]?.key)
        .filter((key) => key !== undefined),
    [selection.rows, displayRows],
  );

  const cellAt = useCallback(
    (cell: Item | undefined): DataGridCell | null => {
      const column = cell ? columns[cell[0]] : undefined;
      const row = cell ? displayRows[cell[1]] : undefined;
      if (!column || !row) {
        return null;
      }
      return { row, column, value: resolveCellValue(pendingChanges, row, column.id) };
    },
    [columns, displayRows, pendingChanges],
  );

  const activeCell = useMemo(() => cellAt(selection.current?.cell), [cellAt, selection]);

  const referenceAt = useCallback(
    (location: Item): DataGridCell | null => {
      const cell = onOpenReference ? cellAt(location) : null;
      return cell?.column.foreignKey && cell.value !== null ? cell : null;
    },
    [onOpenReference, cellAt],
  );

  const provideEditor = useCallback<ProvideEditorCallback<GridCell>>(
    (cell) =>
      cell.kind === GridCellKind.Text &&
      cell.readonly !== true &&
      activeCell &&
      hasCellEditor(activeCell.column)
        ? { editor: CellEditor, disablePadding: true }
        : undefined,
    [activeCell],
  );

  const drawCell = useCallback<DrawCellCallback>(
    ({ ctx, cell, rect, col, row }, drawContent) => {
      if (referenceAt([col, row])) {
        const color = gridTheme.keys.foreign.bgIconHeader ?? "";
        const alignRight = cell.contentAlign === "right";
        drawReferenceLink(ctx, rect, { color, alignRight }, drawContent);
      } else {
        drawContent();
      }
    },
    [referenceAt, gridTheme],
  );

  const emitSelection = useEffectEvent((next: DataGridSelection) => {
    onSelectionChange?.(next);
  });

  const stats = useMemo(() => {
    const cells = selectedCells?.flat() ?? [];
    return cells.length > 1 ? selectionStats(cells) : null;
  }, [selectedCells]);

  useEffect(() => {
    emitSelection({
      cell: activeCell,
      cellCount: range
        ? range.width * range.height
        : selection.rows.length * columns.length + selection.columns.length * displayRows.length,
      rowKeys: selectedRowKeys,
      stats,
    });
  }, [activeCell, range, selection, selectedRowKeys, columns.length, displayRows.length, stats]);

  useEffect(ensureOverlayPortal, []);

  useEffect(() => {
    if (revealed) {
      editorRef.current?.scrollTo(revealed[0], revealed[1]);
      editorRef.current?.focus();
    }
  }, [revealed]);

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
      // The grid draws a header that has its own colors (a key column) in the font of the cells.
      ctx.font = `${theme.headerFontStyle} ${theme.fontFamily}`;
      drawContent();
      const position = sort.findIndex((entry) => entry.columnId === column.id);
      const entry = sort[position];
      if (!entry) {
        return;
      }
      const numbered = sort.length > 1;
      const x = rect.x + rect.width - (numbered ? 22 : 14);
      const y = rect.y + rect.height / 2;
      const tip = entry.direction === "asc" ? -2.5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 3.5, y - tip);
      ctx.lineTo(x, y + tip);
      ctx.lineTo(x + 3.5, y - tip);
      ctx.strokeStyle = theme.accentColor;
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
      if (numbered) {
        ctx.font = `600 ${theme.markerFontStyle} ${theme.fontFamily}`;
        ctx.fillStyle = theme.accentColor;
        ctx.textAlign = "left";
        ctx.fillText(String(position + 1), x + 7, y + 0.5);
      }
    },
    [sort],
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

  const openMenu = (target: MenuTarget): void => {
    menuTargeted.current = true;
    setMenu(target);
  };

  const menuColumn = menu?.kind === "header" ? columns[menu.index] : undefined;
  const allDeleted =
    selectedRowKeys.length > 0 && selectedRowKeys.every((key) => pendingChanges.deleted.has(key));

  return (
    <ContextMenu>
      <ContextMenuTrigger
        ref={wrapperRef}
        className={cn(
          "relative min-h-0 overflow-hidden",
          overLink && "**:cursor-pointer!",
          className,
        )}
        onContextMenuCapture={() => {
          menuTargeted.current = false;
        }}
      >
        <PixelSnap
          revision={gridTheme}
          className="size-full"
          onContextMenu={(event) => {
            if (!menuTargeted.current) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
        >
          <EditedCellContext value={activeCell}>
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
              drawCell={drawCell}
              provideEditor={provideEditor}
              rowHeight={rowHeight}
              headerHeight={rowHeight + 2}
              rowMarkers={{
                kind: "both",
                checkboxStyle: "square",
                startIndex: firstRowNumber,
                width: 52,
              }}
              freezeColumns={freezeColumns}
              gridSelection={selection}
              onGridSelectionChange={(next) => {
                if (!keepSelection.current) {
                  setSelection(next);
                }
              }}
              getCellsForSelection
              onCellsEdited={onCellsEdited}
              validateCell={validateCell}
              onDelete={onDelete}
              fillHandle={editable}
              keybindings={{ search: true, copy: false, cut: false, paste: false }}
              cellActivationBehavior="double-click"
              experimental={isWebKit ? { renderStrategy: "double-buffer" } : undefined}
              onMouseMove={(args) => {
                setOverLink(
                  args.kind === "cell" &&
                    isOnReferenceLink(args.localEventX, args.bounds.width) &&
                    referenceAt(args.location) !== null,
                );
              }}
              onCellClicked={(location, event) => {
                const cell = isOnReferenceLink(event.localEventX, event.bounds.width)
                  ? referenceAt(location)
                  : null;
                if (cell) {
                  event.preventDefault();
                  onOpenReference?.(cell);
                }
              }}
              onCellActivated={(location) => {
                const cell = cellAt(location);
                if (cell?.column.type === "json") {
                  setJsonCell(cell);
                }
              }}
              onCellContextMenu={([col, row]) => {
                if (col >= 0 && selection.columns.hasIndex(col)) {
                  openMenu({ kind: "header", index: col });
                  return;
                }
                if (col >= 0 && !selection.rows.hasIndex(row)) {
                  openMenu({ kind: "cell" });
                  return;
                }
                if (!selection.rows.hasIndex(row)) {
                  setSelection({
                    ...emptySelection,
                    rows: CompactSelection.fromSingleSelection(row),
                  });
                  // Glide selects a cell right after this callback, which would undo the row selection.
                  keepSelection.current = true;
                  queueMicrotask(() => {
                    keepSelection.current = false;
                  });
                }
                openMenu({ kind: "rows" });
              }}
              onHeaderContextMenu={(col) => {
                if (col < 0) {
                  return;
                }
                if (!selection.columns.hasIndex(col)) {
                  setSelection({
                    ...emptySelection,
                    columns: CompactSelection.fromSingleSelection(col),
                  });
                }
                openMenu({ kind: "header", index: col });
              }}
              onColumnResize={(column, size) => {
                if (column.id !== undefined) {
                  const id = column.id;
                  setWidths((current) => ({ ...current, [id]: size }));
                }
              }}
              smoothScrollX
              smoothScrollY
            />
          </EditedCellContext>
        </PixelSnap>
        {displayRows.length === 0 && (
          <DataGridEmpty top={rowHeight + 2} message={emptyMessage} action={emptyAction} />
        )}
      </ContextMenuTrigger>
      <ContextMenuContent
        className="min-w-48"
        finalFocus={() => wrapperRef.current?.querySelector<HTMLElement>("canvas[tabindex]")}
      >
        {menu?.kind === "cell" && (
          <CellMenu
            editable={editable}
            onCopy={() => {
              writeClipboard(copyText());
            }}
            onPaste={pasteFromClipboard}
            onSetNull={setNull}
            onOpenReference={
              onOpenReference && activeCell?.column.foreignKey && activeCell.value !== null
                ? () => {
                    onOpenReference(activeCell);
                  }
                : undefined
            }
            onFilter={
              onFilterByCell && activeCell
                ? () => {
                    onFilterByCell(activeCell);
                  }
                : undefined
            }
          />
        )}
        {menu?.kind === "rows" && (
          <RowMenu
            count={selectedRowKeys.length}
            onCopy={() => {
              writeClipboard(copyText());
            }}
            onDuplicate={
              onDuplicateRows &&
              (() => {
                onDuplicateRows(selectedRowKeys);
              })
            }
            onDelete={
              onDeleteRows &&
              (() => {
                onDeleteRows(selectedRowKeys);
              })
            }
            onRestore={
              allDeleted && onRestoreRows
                ? () => {
                    onRestoreRows(selectedRowKeys);
                  }
                : undefined
            }
          />
        )}
        {menuColumn && (
          <HeaderMenu
            sorted={sort.find((entry) => entry.columnId === menuColumn.id)?.direction}
            pinned={menu?.kind === "header" && menu.index < freezeColumns}
            onSort={
              onSortChange &&
              ((direction) => {
                onSortChange(
                  direction
                    ? [{ columnId: menuColumn.id, direction }]
                    : sort.filter((entry) => entry.columnId !== menuColumn.id),
                );
              })
            }
            onCopyName={() => {
              writeClipboard(menuColumn.title);
            }}
            onCopyValues={() => {
              writeClipboard(copyText());
            }}
            onPin={
              onPinColumn &&
              ((pinned) => {
                onPinColumn(menuColumn.id, pinned);
              })
            }
            onHide={
              onHideColumn &&
              (() => {
                onHideColumn(menuColumn.id);
              })
            }
          />
        )}
      </ContextMenuContent>
      {jsonCell && (
        <JsonCellDialog
          column={jsonCell.column}
          value={jsonCell.value}
          onApply={
            editable && !jsonCell.column.readOnly && !pendingChanges.deleted.has(jsonCell.row.key)
              ? (value) => {
                  onEdit([
                    {
                      rowKey: jsonCell.row.key,
                      columnId: jsonCell.column.id,
                      value,
                      original: jsonCell.row.values[jsonCell.column.id] ?? null,
                    },
                  ]);
                }
              : undefined
          }
          onClose={() => {
            setJsonCell(null);
            editorRef.current?.focus();
          }}
        />
      )}
    </ContextMenu>
  );
}
