import { useEffect } from "react";
import { getPreferences } from "@/features/settings/preferences-store.ts";
import { checkForUpdates } from "@/features/updates/check-for-updates.ts";

export function useUpdateCheck(): void {
  useEffect(() => {
    if (getPreferences().checkForUpdates) {
      void checkForUpdates(true);
    }
  }, []);
}
