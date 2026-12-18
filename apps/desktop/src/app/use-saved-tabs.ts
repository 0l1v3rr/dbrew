import { useEffect, useState } from "react";
import type { SavedTab } from "@/features/settings/api.ts";
import type { TabsState } from "@/components/workspace-tabs/tab-actions.ts";
import { loadTabsToRestore, saveTabs } from "@/features/settings/api.ts";

export function useSavedTabs(): [
  TabsState<SavedTab>,
  React.Dispatch<React.SetStateAction<TabsState<SavedTab>>>,
] {
  const [tabs, setTabs] = useState<TabsState<SavedTab>>({ tabs: [], activeId: null });
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    let active = true;
    loadTabsToRestore().then(
      (saved) => {
        if (active) {
          setTabs(saved);
          setRestored(true);
        }
      },
      () => {
        if (active) {
          setRestored(true);
        }
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (restored) {
      saveTabs(tabs).catch(() => undefined);
    }
  }, [tabs, restored]);

  return [tabs, setTabs];
}
