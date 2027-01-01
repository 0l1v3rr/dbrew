import { useRef, useState } from "react";
import type { QueryResult } from "@/bindings.gen.ts";
import { toast } from "@/components/ui/toast.tsx";
import { runQuery, stopQuery, unfilteredWrites } from "@/features/query/api.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type QueryRun = {
  running: boolean;
  result: QueryResult | null;
  error: string | null;
  stopped: boolean;
  milliseconds: number | null;
  /** The statements without a WHERE to ask about, or null. Nothing ran yet. */
  unfiltered: readonly string[] | null;
  run: (sql: string) => void;
  runAnyway: () => void;
  /** Drops the run that waits for an answer. */
  cancel: () => void;
  stop: () => void;
};

type Outcome = Pick<QueryRun, "result" | "error" | "stopped" | "milliseconds">;

const nothing: Outcome = { result: null, error: null, stopped: false, milliseconds: null };

export function useQueryRun(connectionId: string, onDone: (result: QueryResult) => void): QueryRun {
  const [running, setRunning] = useState(false);
  const [outcome, setOutcome] = useState(nothing);
  const [waiting, setWaiting] = useState<{ sql: string; statements: string[] } | null>(null);
  const runId = useRef<string | null>(null);
  const stopping = useRef(false);

  const start = (id: string, sql: string): void => {
    runId.current = id;
    stopping.current = false;
    setRunning(true);
    const started = performance.now();

    runQuery(connectionId, id, sql)
      .then(
        (result) => {
          setOutcome({
            ...nothing,
            result,
            milliseconds: Math.round(performance.now() - started),
          });
          onDone(result);
        },
        (error: unknown) => {
          setOutcome({ ...nothing, error: errorMessage(error), stopped: stopping.current });
        },
      )
      .finally(() => {
        runId.current = null;
        setRunning(false);
      });
  };

  const run = (sql: string): void => {
    if (runId.current !== null) {
      return;
    }
    const id = crypto.randomUUID();
    runId.current = id;

    unfilteredWrites(connectionId, sql).then(
      (statements) => {
        if (statements.length === 0) {
          start(id, sql);
        } else {
          runId.current = null;
          setWaiting({ sql, statements });
        }
      },
      (error: unknown) => {
        runId.current = null;
        setOutcome({ ...nothing, error: errorMessage(error) });
      },
    );
  };

  const runAnyway = (): void => {
    if (waiting !== null && runId.current === null) {
      setWaiting(null);
      start(crypto.randomUUID(), waiting.sql);
    }
  };

  const cancel = (): void => {
    setWaiting(null);
  };

  const stop = (): void => {
    if (runId.current === null) {
      return;
    }
    stopping.current = true;
    stopQuery(connectionId, runId.current).catch((error: unknown) => {
      toast.add({
        title: "Could not stop the query",
        description: errorMessage(error),
        type: "error",
      });
    });
  };

  return {
    running,
    ...outcome,
    unfiltered: waiting?.statements ?? null,
    run,
    runAnyway,
    cancel,
    stop,
  };
}
