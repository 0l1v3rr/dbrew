import { useEffect, useState } from "react";
import type { SchemaNode } from "@/features/connections/types.ts";
import { loadSchemaObjects, type SchemaObjects } from "@/features/structure/api.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type SchemaObjectsData = {
  /** Stays while the same schema loads again. */
  objects: SchemaObjects | null;
  error: string | null;
};

type Loaded = SchemaObjectsData & { schemaId: string };

/**
 * The functions, triggers and types of a schema, read on their own: they never hold up the tables,
 * and what fails here leaves those alone.
 */
export function useSchemaObjects(
  connectionId: string,
  schema: readonly SchemaNode[],
  schemaId: string | null,
  reloads: number,
  enabled: boolean,
): SchemaObjectsData {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!enabled || schemaId === null) {
      return;
    }

    let active = true;
    loadSchemaObjects(connectionId, schemaId).then(
      (objects) => {
        if (active) {
          setLoaded({ schemaId, objects, error: null });
        }
      },
      (error: unknown) => {
        if (active) {
          setLoaded({ schemaId, objects: null, error: errorMessage(error) });
        }
      },
    );

    return () => {
      active = false;
    };
  }, [connectionId, schema, schemaId, reloads, enabled]);

  return loaded?.schemaId === schemaId ? loaded : { objects: null, error: null };
}
