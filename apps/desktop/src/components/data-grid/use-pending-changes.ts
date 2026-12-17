import { useMemo, useReducer } from "react";
import {
  countPendingChanges,
  emptyPendingChanges,
  pendingChangesReducer,
  type PendingChanges,
} from "@/components/data-grid/pending-changes.ts";
import type { CellEdit, InsertedRow } from "@/components/data-grid/types.ts";

export type PendingChangesController = {
  changes: PendingChanges;
  count: number;
  edit: (edits: readonly CellEdit[]) => void;
  insert: (rows: readonly InsertedRow[]) => void;
  remove: (rowKeys: readonly string[]) => void;
  restore: (rowKeys: readonly string[]) => void;
  forget: (rowKeys: readonly string[]) => void;
  discard: () => void;
};

export function usePendingChanges(): PendingChangesController {
  const [changes, dispatch] = useReducer(pendingChangesReducer, emptyPendingChanges);

  return useMemo(
    () => ({
      changes,
      count: countPendingChanges(changes),
      edit: (edits) => {
        dispatch({ type: "edit", edits });
      },
      insert: (rows) => {
        dispatch({ type: "insert", rows });
      },
      remove: (rowKeys) => {
        dispatch({ type: "delete", rowKeys });
      },
      restore: (rowKeys) => {
        dispatch({ type: "restore", rowKeys });
      },
      forget: (rowKeys) => {
        dispatch({ type: "forget", rowKeys });
      },
      discard: () => {
        dispatch({ type: "discard" });
      },
    }),
    [changes],
  );
}
