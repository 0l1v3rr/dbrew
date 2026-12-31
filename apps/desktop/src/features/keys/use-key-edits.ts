import { useMemo, useState } from "react";
import {
  countPendingChanges,
  emptyPendingChanges,
  type PendingChanges,
  type PendingChangesAction,
  pendingChangesReducer,
} from "@/components/data-grid/pending-changes.ts";

export type KeyEdits = {
  /** Another text for a string or a JSON document. */
  text: string | null;
  entries: PendingChanges;
};

export type KeyEditsStore = {
  of: (key: string) => KeyEdits;
  setText: (key: string, text: string | null) => void;
  changeEntries: (key: string, action: PendingChangesAction) => void;
  discard: (key: string) => void;
  count: number;
};

const noEdits: KeyEdits = { text: null, entries: emptyPendingChanges };

export function countKeyEdits({ text, entries }: KeyEdits): number {
  return (text === null ? 0 : 1) + countPendingChanges(entries);
}

/** The edits of every key of a tab, kept while the user looks at another key. */
export function useKeyEdits(): KeyEditsStore {
  const [keys, setKeys] = useState<ReadonlyMap<string, KeyEdits>>(new Map());

  return useMemo(() => {
    const change = (key: string, update: (edits: KeyEdits) => KeyEdits): void => {
      setKeys((current) => {
        const next = new Map(current);
        const edits = update(current.get(key) ?? noEdits);
        if (countKeyEdits(edits) === 0) {
          next.delete(key);
        } else {
          next.set(key, edits);
        }
        return next;
      });
    };
    return {
      of: (key) => keys.get(key) ?? noEdits,
      setText: (key, text) => {
        change(key, (edits) => ({ ...edits, text }));
      },
      changeEntries: (key, action) => {
        change(key, (edits) => ({
          ...edits,
          entries: pendingChangesReducer(edits.entries, action),
        }));
      },
      discard: (key) => {
        change(key, () => noEdits);
      },
      count: [...keys.values()].reduce((sum, edits) => sum + countKeyEdits(edits), 0),
    };
  }, [keys]);
}
