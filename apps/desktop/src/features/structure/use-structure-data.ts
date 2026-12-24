import { useEffect, useState } from "react";
import type { SchemaNode } from "@/features/connections/types.ts";
import {
  loadSchemaStructure,
  loadTableStructure,
  type SchemaStructure,
  type TableStructure,
} from "@/features/structure/api.ts";
import type { StructureLocation } from "@/features/structure/structure-model.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type StructureData = {
  /** The schema of the location. It stays while the same schema loads again. */
  structure: SchemaStructure | null;
  /** The table of the location, when it is on one. */
  table: TableStructure | null;
  error: string | null;
  loading: boolean;
};

type Place = Pick<StructureLocation, "schemaId" | "tableId">;

type Loaded = Place & {
  schema: readonly SchemaNode[];
  reloads: number;
  structure: SchemaStructure | null;
  table: TableStructure | null;
  error: string | null;
};

/**
 * What a structure tab shows at its location, read again when the location changes, when the
 * schema tree of the connection was refreshed and whenever `reloads` goes up.
 */
export function useStructureData(
  connectionId: string,
  schema: readonly SchemaNode[],
  { schemaId, tableId }: Place,
  reloads: number,
  enabled: boolean,
): StructureData {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const wanted = enabled && schemaId !== null;

  useEffect(() => {
    if (!enabled || schemaId === null) {
      return;
    }

    let active = true;
    const at = { schema, reloads, schemaId, tableId };
    Promise.all([
      loadSchemaStructure(connectionId, schemaId),
      tableId === null ? null : loadTableStructure(connectionId, tableId),
    ]).then(
      ([structure, table]) => {
        if (active) {
          setLoaded({ ...at, structure, table, error: null });
        }
      },
      (error: unknown) => {
        if (active) {
          setLoaded({ ...at, structure: null, table: null, error: errorMessage(error) });
        }
      },
    );

    return () => {
      active = false;
    };
  }, [connectionId, schema, schemaId, tableId, reloads, enabled]);

  const sameSchema = loaded !== null && loaded.schemaId === schemaId;
  const current =
    sameSchema &&
    loaded.tableId === tableId &&
    loaded.schema === schema &&
    loaded.reloads === reloads;

  return {
    structure: sameSchema ? loaded.structure : null,
    table: sameSchema && loaded.tableId === tableId ? loaded.table : null,
    error: current ? loaded.error : null,
    loading: wanted && !current,
  };
}
