import { useRef, useState } from "react";
import type { QueryResult } from "@/bindings.gen.ts";
import { toast } from "@/components/ui/toast.tsx";
import { runQuery, stopQuery } from "@/features/query/api.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type QueryRun = {
  running: boolean;
  result: QueryResult | null;
  error: string | null;
  stopped: boolean;
  milliseconds: number | null;
  run: (sql: string) => void;
  stop: () => void;
};

type Outcome = Pick<QueryRun, "result" | "error" | "stopped" | "milliseconds">;

const nothing: Outcome = { result: null, error: null, stopped: false, milliseconds: null };

export function useQueryRun(connectionId: string, onDone: (result: QueryResult) => void): QueryRun {
  const [running, setRunning] = useState(false);
  const [outcome, setOutcome] = useState(nothing);
  const runId = useRef<string | null>(null);
  const stopping = useRef(false);

  const run = (sql: string): void => {
    if (runId.current !== null) {
      return;
    }
    const id = crypto.randomUUID();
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

  return { running, ...outcome, run, stop };
}
