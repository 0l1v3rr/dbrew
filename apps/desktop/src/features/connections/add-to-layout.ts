import type { ConnectionLayout } from "@/features/connections/types.ts";

/**
 * The layout with the projects and connections only the stored one has. A new connection goes below
 * the one it follows there; what was already here stays where it is, also in the middle of a drag.
 */
export function addToLayout(current: ConnectionLayout, stored: ConnectionLayout): ConnectionLayout {
  const known = new Set(Object.values(current).flat());
  const next = { ...current };
  for (const [groupId, storedIds] of Object.entries(stored)) {
    const ids = [...(current[groupId] ?? [])];
    storedIds.forEach((id, index) => {
      if (!known.has(id)) {
        const above = storedIds[index - 1];
        ids.splice(above === undefined ? 0 : ids.indexOf(above) + 1 || ids.length, 0, id);
      }
    });
    next[groupId] = ids;
  }
  return next;
}
