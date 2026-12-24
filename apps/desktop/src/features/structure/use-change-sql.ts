import { useEffect, useState } from "react";
import type { StructureChange } from "@/bindings.gen.ts";
import { structureChangeSql } from "@/features/structure/api.ts";
import { errorMessage } from "@/lib/error-message.ts";

const TYPING_PAUSE_MS = 150;

type Preview = { change: StructureChange; sql: string | null; error: string | null };

export type ChangeSql = {
  /** The SQL of the change as it is now; null until it is there. */
  sql: string | null;
  /** The last SQL that was written, to show until the next one is there. */
  shown: string | null;
  error: string | null;
};

/** The SQL of a change, written again when the change does. Pass a memoized change. */
export function useChangeSql(connectionId: string, change: StructureChange | null): ChangeSql {
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    if (change === null) {
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      structureChangeSql(connectionId, change).then(
        (sql) => {
          if (active) {
            setPreview({ change, sql, error: null });
          }
        },
        (error: unknown) => {
          if (active) {
            setPreview({ change, sql: null, error: errorMessage(error) });
          }
        },
      );
    }, TYPING_PAUSE_MS);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [connectionId, change]);

  if (change === null) {
    return { sql: null, shown: null, error: null };
  }
  return {
    sql: preview?.change === change ? preview.sql : null,
    shown: preview?.sql ?? null,
    error: preview?.error ?? null,
  };
}
