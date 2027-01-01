import { MoonIcon, SearchIcon, TableIcon } from "lucide-react";
import { useState } from "react";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import { PlugPlusIcon } from "@/components/plug-plus-icon.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { Button } from "@/components/ui/button.tsx";
import { CommandPalette, type PaletteGroup } from "@/features/command-palette/command-palette.tsx";
import { setTheme } from "@/features/settings/theme-store.ts";
import { useHotkey } from "@/hooks/use-hotkey.ts";

const nothing = (): void => undefined;

const groups: PaletteGroup[] = [
  {
    heading: "Tables",
    items: ["customers", "orders", "order_items", "products"].map((table) => ({
      id: table,
      label: table,
      detail: "Shop / public",
      icon: <TableIcon />,
      trailing: <EnvironmentBadge environment="development" />,
      onSelect: nothing,
    })),
  },
  {
    heading: "Connections",
    items: (["development", "production"] as const).map((environment) => ({
      id: environment,
      label: "Shop",
      detail: "db.shop.internal:5432",
      icon: <EngineIcon engine="postgres" size="sm" />,
      trailing: <EnvironmentBadge environment={environment} />,
      onSelect: nothing,
    })),
  },
  {
    heading: "Actions",
    items: [
      {
        id: "connection",
        label: "New Connection",
        icon: <PlugPlusIcon />,
        trailing: <Shortcut keys={["mod", "shift", "n"]} />,
        onSelect: nothing,
      },
      {
        id: "theme",
        label: "Switch to Dark Theme",
        icon: <MoonIcon />,
        onSelect: () => {
          setTheme("dark");
        },
      },
    ],
  },
];

export function CommandPaletteDemo(): React.JSX.Element {
  const [open, setOpen] = useState(false);

  useHotkey({ key: "k", mod: true }, () => {
    setOpen((current) => !current);
  });

  return (
    <>
      <Button
        variant="outline"
        className="w-full max-w-sm justify-start text-muted-foreground"
        onClick={() => {
          setOpen(true);
        }}
      >
        <SearchIcon data-icon="inline-start" />
        Jump to a table, query or action
        <Shortcut keys={["mod", "k"]} className="ml-auto" />
      </Button>
      <CommandPalette open={open} groups={groups} onOpenChange={setOpen} />
    </>
  );
}
