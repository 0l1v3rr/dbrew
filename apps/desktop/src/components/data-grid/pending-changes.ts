import type { CellEdit, CellValue, DataRow } from "@/components/data-grid/types.ts";

export type PendingChanges = {
  edits: ReadonlyMap<string, Readonly<Record<string, CellValue>>>;
  inserted: readonly DataRow[];
  deleted: ReadonlySet<string>;
};

export type PendingChangesAction =
  | { type: "edit"; edits: readonly CellEdit[] }
  | { type: "insert"; row: DataRow }
  | { type: "delete"; rowKeys: readonly string[] }
  | { type: "restore"; rowKeys: readonly string[] }
  | { type: "discard" };

export type PendingChange =
  | { kind: "update"; rowKey: string; values: Readonly<Record<string, CellValue>> }
  | { kind: "insert"; row: DataRow }
  | { kind: "delete"; rowKey: string };

export const emptyPendingChanges: PendingChanges = {
  edits: new Map(),
  inserted: [],
  deleted: new Set(),
};

function applyEdits(state: PendingChanges, edits: readonly CellEdit[]): PendingChanges {
  const insertedIndex = new Map(state.inserted.map((row, index) => [row.key, index]));
  const inserted = [...state.inserted];
  const nextEdits = new Map(state.edits);

  for (const edit of edits) {
    if (state.deleted.has(edit.rowKey)) {
      continue;
    }

    const index = insertedIndex.get(edit.rowKey);
    const insertedRow = index === undefined ? undefined : inserted[index];

    if (index !== undefined && insertedRow) {
      inserted[index] = {
        key: insertedRow.key,
        values: { ...insertedRow.values, [edit.columnId]: edit.value },
      };
      continue;
    }

    const others = Object.entries(nextEdits.get(edit.rowKey) ?? {}).filter(
      ([columnId]) => columnId !== edit.columnId,
    );
    const entries: [string, CellValue][] =
      edit.value === edit.original ? others : [...others, [edit.columnId, edit.value]];

    if (entries.length === 0) {
      nextEdits.delete(edit.rowKey);
    } else {
      nextEdits.set(edit.rowKey, Object.fromEntries(entries));
    }
  }

  return { ...state, edits: nextEdits, inserted };
}

export function pendingChangesReducer(
  state: PendingChanges,
  action: PendingChangesAction,
): PendingChanges {
  switch (action.type) {
    case "edit":
      return applyEdits(state, action.edits);
    case "insert":
      return { ...state, inserted: [...state.inserted, action.row] };
    case "delete": {
      const keys = new Set(action.rowKeys);
      const deleted = new Set(state.deleted);

      for (const key of keys) {
        if (!state.inserted.some((row) => row.key === key)) {
          deleted.add(key);
        }
      }

      return {
        ...state,
        inserted: state.inserted.filter((row) => !keys.has(row.key)),
        deleted,
      };
    }
    case "restore": {
      const deleted = new Set(state.deleted);

      for (const key of action.rowKeys) {
        deleted.delete(key);
      }

      return { ...state, deleted };
    }
    case "discard":
      return emptyPendingChanges;
  }
}

export function resolveCellValue(
  changes: PendingChanges,
  row: DataRow,
  columnId: string,
): CellValue {
  const rowEdits = changes.edits.get(row.key);

  if (rowEdits && Object.hasOwn(rowEdits, columnId)) {
    return rowEdits[columnId] ?? null;
  }

  return row.values[columnId] ?? null;
}

export function isCellEdited(changes: PendingChanges, rowKey: string, columnId: string): boolean {
  const rowEdits = changes.edits.get(rowKey);
  return rowEdits !== undefined && Object.hasOwn(rowEdits, columnId);
}

export function listPendingChanges(changes: PendingChanges): PendingChange[] {
  const updates: PendingChange[] = [...changes.edits]
    .filter(([rowKey]) => !changes.deleted.has(rowKey))
    .map(([rowKey, values]) => ({ kind: "update", rowKey, values }));
  const inserts: PendingChange[] = changes.inserted.map((row) => ({ kind: "insert", row }));
  const deletes: PendingChange[] = [...changes.deleted].map((rowKey) => ({
    kind: "delete",
    rowKey,
  }));

  return [...updates, ...inserts, ...deletes];
}

export function countPendingChanges(changes: PendingChanges): number {
  return listPendingChanges(changes).length;
}

export function applyPendingChanges(rows: readonly DataRow[], changes: PendingChanges): DataRow[] {
  const kept = rows
    .filter((row) => !changes.deleted.has(row.key))
    .map((row) => {
      const rowEdits = changes.edits.get(row.key);
      return rowEdits ? { key: row.key, values: { ...row.values, ...rowEdits } } : row;
    });

  return [...kept, ...changes.inserted];
}
