import { ChoiceCard } from "@/components/choice-cards/choice-card.tsx";
import { ChoiceCardGroup } from "@/components/choice-cards/choice-card-group.tsx";
import type { Theme } from "@/bindings.gen.ts";
import { ThemePreview } from "@/features/settings/theme-preview.tsx";
import { themeSchema } from "@/features/settings/theme-store.ts";
import { useTheme } from "@/features/settings/use-theme.ts";

const options: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function ColorSchemePicker(): React.JSX.Element {
  const [theme, setTheme] = useTheme();

  return (
    <ChoiceCardGroup
      label="Color scheme"
      value={theme}
      onValueChange={(value) => {
        const parsed = themeSchema.safeParse(value);
        if (parsed.success) {
          setTheme(parsed.data);
        }
      }}
      className="grid-cols-3"
    >
      {options.map(({ value, label }) => (
        <ChoiceCard key={value} value={value} label={label}>
          <ThemePreview theme={value} />
          {label}
        </ChoiceCard>
      ))}
    </ChoiceCardGroup>
  );
}
