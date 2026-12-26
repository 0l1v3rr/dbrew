import { useCallback, useMemo, useState } from "react";
import { countEdits, type Edits, noEdits } from "@/features/users/access-model.ts";

export type EditsStore = {
  /** The edits of one grid. */
  of: (grid: string) => Edits;
  change: (grid: string, update: (edits: Edits) => Edits) => void;
  /** Forgets the edits of a user that is gone. */
  forget: (user: string) => void;
  count: number;
};

/** The grid with the permissions of a user in a schema. */
export function grantsKey(user: string, schema: string): string {
  return `${JSON.stringify(user)} on ${schema}`;
}

/** The list with the roles of a user. */
export function rolesKey(user: string): string {
  return `${JSON.stringify(user)} roles`;
}

/** The edits of the permission grids of a tab, kept while the user looks at another part of it. */
export function useEdits(): EditsStore {
  const [grids, setGrids] = useState<ReadonlyMap<string, Edits>>(new Map());

  const change = useCallback((grid: string, update: (edits: Edits) => Edits) => {
    setGrids((current) => {
      const next = new Map(current);
      const edits = update(current.get(grid) ?? noEdits);
      if (edits.size === 0) {
        next.delete(grid);
      } else {
        next.set(grid, edits);
      }
      return next;
    });
  }, []);

  const forget = useCallback((user: string) => {
    setGrids(
      (current) =>
        new Map([...current].filter(([grid]) => !grid.startsWith(`${JSON.stringify(user)} `))),
    );
  }, []);

  return useMemo(
    () => ({
      of: (grid) => grids.get(grid) ?? noEdits,
      change,
      forget,
      count: [...grids.values()].reduce((sum, edits) => sum + countEdits(edits), 0),
    }),
    [grids, change, forget],
  );
}
