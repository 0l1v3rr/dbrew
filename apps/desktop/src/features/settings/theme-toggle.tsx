import { MonitorIcon, MoonIcon, SunIcon } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import type { Theme } from "@/bindings.gen.ts";
import { themeSchema } from "@/features/settings/theme-store.ts";
import { useTheme } from "@/features/settings/use-theme.ts";

const options: { value: Theme; label: string; icon: React.ComponentType }[] = [
  { value: "light", label: "Light", icon: SunIcon },
  { value: "dark", label: "Dark", icon: MoonIcon },
  { value: "system", label: "System", icon: MonitorIcon },
];

export function ThemeToggle(): React.JSX.Element {
  const [theme, setTheme] = useTheme();

  return (
    <ToggleGroup
      variant="outline"
      size="sm"
      spacing={0}
      value={[theme]}
      onValueChange={(values) => {
        const next = themeSchema.safeParse(values[0]);
        if (next.success) {
          setTheme(next.data);
        }
      }}
      aria-label="Theme"
    >
      {options.map(({ value, label, icon: Icon }) => (
        <Tooltip key={value}>
          <TooltipTrigger render={<ToggleGroupItem value={value} aria-label={label} />}>
            <Icon />
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </ToggleGroup>
  );
}
