import { useEffect, useState } from "react";
import type { TableTab } from "@/app/main-panel.tsx";
import type { TabsState } from "@/components/workspace-tabs/tab-actions.ts";
import { loadTabsToRestore, saveTabs } from "@/features/settings/api.ts";

export function useSavedTabs(): [
  TabsState<TableTab>,
  React.Dispatch<React.SetStateAction<TabsState<TableTab>>>,
] {
  const [tabs, setTabs] = useState<TabsState<TableTab>>({ tabs: [], activeId: null });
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
