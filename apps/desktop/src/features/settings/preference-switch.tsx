import { Switch } from "@/components/ui/switch.tsx";
import { type Preferences, setPreferences } from "@/features/settings/preferences-store.ts";
import { usePreferences } from "@/features/settings/use-preferences.ts";

export type PreferenceSwitchProps = {
  name: "restoreTabs" | "lineNumbers" | "checkForUpdates";
  label: string;
};

export function PreferenceSwitch({ name, label }: PreferenceSwitchProps): React.JSX.Element {
  const preferences = usePreferences();

  return (
    <Switch
      aria-label={label}
      checked={preferences[name]}
      onCheckedChange={(next) => {
        const changes: Partial<Preferences> = {};
        changes[name] = next;
        setPreferences(changes);
      }}
    />
  );
}
