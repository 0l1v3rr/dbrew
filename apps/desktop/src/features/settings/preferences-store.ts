import type { Preferences_Serialize } from "@/bindings.gen.ts";
import { toast } from "@/components/ui/toast.tsx";
import { defaultPreferences, loadPreferences, savePreferences } from "@/features/settings/api.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type Preferences = Preferences_Serialize;

export const rowLimits = [100, 500, 1000, 5000];

const listeners = new Set<() => void>();
let current: Preferences = defaultPreferences;

function publish(next: Preferences): void {
  current = next;
  listeners.forEach((listener) => {
    listener();
  });
}

export async function initPreferences(): Promise<void> {
  publish(await loadPreferences().catch(() => defaultPreferences));
}

export function getPreferences(): Preferences {
  return current;
}

export function setPreferences(changes: Partial<Preferences>): void {
  const previous = current;
  publish({ ...current, ...changes });
  savePreferences(current).catch((error: unknown) => {
    publish(previous);
    toast.add({
      title: "Could not save the setting",
      description: errorMessage(error),
      type: "error",
    });
  });
}

export function subscribePreferences(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
