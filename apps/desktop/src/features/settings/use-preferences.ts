import { useSyncExternalStore } from "react";
import {
  getPreferences,
  subscribePreferences,
  type Preferences,
} from "@/features/settings/preferences-store.ts";

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribePreferences, getPreferences);
}
