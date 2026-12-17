import { OptionSelect } from "@/components/option-select.tsx";
import { setPreferences } from "@/features/settings/preferences-store.ts";
import { usePreferences } from "@/features/settings/use-preferences.ts";

export type PreferenceSelectProps = {
  name: "rowLimit" | "fontSize";
  label: string;
  options: { label: string; value: string }[];
};

export function PreferenceSelect({
  name,
  label,
  options,
}: PreferenceSelectProps): React.JSX.Element {
  const preferences = usePreferences();

  return (
    <OptionSelect
      label={label}
      options={options}
      value={String(preferences[name])}
      onValueChange={(value) => {
        const number = Number(value);
        setPreferences(name === "rowLimit" ? { rowLimit: number } : { fontSize: number });
      }}
    />
  );
}
