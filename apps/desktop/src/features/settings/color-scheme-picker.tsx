import type { Theme } from "@/bindings.gen.ts";
import { ThemePreview } from "@/features/settings/theme-preview.tsx";
import { useTheme } from "@/features/settings/use-theme.ts";
import { cn } from "@/lib/utils.ts";

const options: { value: Theme; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function ColorSchemePicker(): React.JSX.Element {
  const [theme, setTheme] = useTheme();

  return (
    <div role="radiogroup" aria-label="Color scheme" className="grid w-full grid-cols-3 gap-3">
      {options.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          onClick={() => {
            setTheme(value);
          }}
          className={cn(
            "flex flex-col gap-2 rounded-lg border p-2 text-xs text-muted-foreground outline-none hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring/50",
            theme === value && "border-primary text-foreground ring-1 ring-primary",
          )}
        >
          <ThemePreview theme={value} />
          {label}
        </button>
      ))}
    </div>
  );
}
