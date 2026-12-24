import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast.tsx";
import { stopQuery } from "@/features/query/api.ts";
import { countRows } from "@/features/table/api.ts";
import { errorMessage } from "@/lib/error-message.ts";

/** A count that runs, or the rows it found. */
export type CountState = { runId: string } | { rows: number };

export type RowCounts = {
  get: (table: string, filter?: string) => CountState | undefined;
  start: (table: string, filter?: string) => void;
  stop: (table: string, filter?: string) => void;
  /** Forgets every count, because the rows may have changed, and stops the ones that run. */
  clear: () => void;
  /** Goes up with every `clear`. */
  cleared: number;
};

function countKey(table: string, filter: string): string {
  return `${table}\n${filter}`;
}

/** Exact row counts, which never run in the background: on a large table one can take minutes. */
export function useRowCounts(connectionId: string): RowCounts {
  const [counts, setCounts] = useState<ReadonlyMap<string, CountState>>(new Map());
  const [cleared, setCleared] = useState(0);
  const running = useRef(new Map<string, string>());

  const stopRun = useCallback(
    (key: string): void => {
      const runId = running.current.get(key);
      if (runId !== undefined) {
        running.current.delete(key);
        stopQuery(connectionId, runId).catch(() => undefined);
      }
    },
    [connectionId],
  );

  const stopAll = useCallback((): void => {
    for (const key of [...running.current.keys()]) {
      stopRun(key);
    }
  }, [stopRun]);

  useEffect(() => stopAll, [stopAll]);

  const put = (key: string, state: CountState | null): void => {
    setCounts((current) => {
      const next = new Map(current);
      if (state === null) {
        next.delete(key);
      } else {
        next.set(key, state);
      }
      return next;
    });
  };

  const start = (table: string, filter = ""): void => {
    const key = countKey(table, filter);
    if (running.current.has(key)) {
      return;
    }
    const runId = crypto.randomUUID();
    running.current.set(key, runId);
    put(key, { runId });

    // A run that was stopped or replaced has nothing to say any more.
    const finish = (then: () => void): void => {
      if (running.current.get(key) === runId) {
        running.current.delete(key);
        then();
      }
    };
    countRows(connectionId, runId, table, filter).then(
      (rows) => {
        finish(() => {
          put(key, { rows });
        });
      },
      (error: unknown) => {
        finish(() => {
          put(key, null);
          toast.add({
            title: "Could not count the rows",
            description: errorMessage(error),
            type: "error",
          });
        });
      },
    );
  };

  return {
    get: (table, filter = "") => counts.get(countKey(table, filter)),
    start,
    stop: (table, filter = "") => {
      const key = countKey(table, filter);
      stopRun(key);
      put(key, null);
    },
    clear: () => {
      stopAll();
      setCounts(new Map());
      setCleared((value) => value + 1);
    },
    cleared,
  };
}
