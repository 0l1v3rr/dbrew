import type { StructureChange } from "@/bindings.gen.ts";
import { structureChangeSql } from "@/features/structure/api.ts";
import { type ChangePreviewState, useChangePreview } from "@/hooks/use-change-preview.ts";

/** The SQL of a change, written again when the change does. Pass a memoized change. */
export function useChangeSql(
  connectionId: string,
  change: StructureChange | null,
): ChangePreviewState {
  return useChangePreview((next) => structureChangeSql(connectionId, next), change);
}
