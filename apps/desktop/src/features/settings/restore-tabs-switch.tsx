import { Switch } from "@/components/ui/switch.tsx";
import { setPreferences } from "@/features/settings/preferences-store.ts";
import { usePreferences } from "@/features/settings/use-preferences.ts";

export function RestoreTabsSwitch(): React.JSX.Element {
  const { restoreTabs } = usePreferences();

  return (
    <Switch
      aria-label="Restore tabs"
      checked={restoreTabs}
      onCheckedChange={(next) => {
        setPreferences({ restoreTabs: next });
      }}
    />
  );
}
