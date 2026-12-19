import { useEffect, useState } from "react";
import type { ForeignKey } from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import { loadForeignKeys, loadTableDetails } from "@/features/diagram/api.ts";
import type { TableDetails } from "@/features/diagram/diagram-model.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type DiagramData = {
  keys: readonly ForeignKey[];
  details: readonly TableDetails[];
  error: string | null;
  loading: boolean;
};

type Loaded = {
  schema: readonly SchemaNode[];
  keys: readonly ForeignKey[];
  details: readonly TableDetails[];
  error: string | null;
};

const noKeys: readonly ForeignKey[] = [];
const noDetails: readonly TableDetails[] = [];

/** The foreign keys and table details of a connection, read again whenever its schema was refreshed. */
export function useDiagramData(
  connectionId: string,
  schema: readonly SchemaNode[],
  enabled: boolean,
): DiagramData {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let active = true;
    Promise.all([loadForeignKeys(connectionId), loadTableDetails(connectionId)]).then(
      ([keys, details]) => {
        if (active) {
          setLoaded({ schema, keys, details, error: null });
        }
      },
      (error: unknown) => {
        if (active) {
          setLoaded({ schema, keys: noKeys, details: noDetails, error: errorMessage(error) });
        }
      },
    );

    return () => {
      active = false;
    };
  }, [connectionId, schema, enabled]);

  return {
    keys: loaded?.keys ?? noKeys,
    details: loaded?.details ?? noDetails,
    error: loaded?.error ?? null,
    loading: enabled && loaded?.schema !== schema,
  };
}
