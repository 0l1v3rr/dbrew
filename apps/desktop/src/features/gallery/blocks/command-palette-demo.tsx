import { FileCodeIcon, HistoryIcon, MoonIcon, PlusIcon, SearchIcon, TableIcon } from "lucide-react";
import { useState } from "react";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command.tsx";
import { useHotkey } from "@/hooks/use-hotkey.ts";
import { setTheme } from "@/features/settings/theme-store.ts";

const tables = ["customers", "orders", "order_items", "products"];

export function CommandPaletteDemo(): React.JSX.Element {
  const [open, setOpen] = useState(false);

  useHotkey({ key: "k", mod: true }, () => {
    setOpen((current) => !current);
  });

  function close(): void {
    setOpen(false);
  }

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
      <CommandDialog open={open} onOpenChange={setOpen}>
        <Command>
          <CommandInput placeholder="Type a table, query or command" />
          <CommandList>
            <CommandEmpty>Nothing found.</CommandEmpty>
            <CommandGroup heading="Tables">
              {tables.map((table) => (
                <CommandItem key={table} onSelect={close}>
                  <TableIcon />
                  <span className="font-mono text-[13px]">public.{table}</span>
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="Connections">
              <CommandItem onSelect={close}>
                <EngineIcon engine="postgres" size="sm" />
                Shop
                <CommandShortcut>
                  <EnvironmentBadge kind="development" label="dev" />
                </CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={close}>
                <EngineIcon engine="postgres" size="sm" />
                Shop
                <CommandShortcut>
                  <EnvironmentBadge kind="production" label="prod" />
                </CommandShortcut>
              </CommandItem>
            </CommandGroup>
            <CommandSeparator />
            <CommandGroup heading="Actions">
              <CommandItem onSelect={close}>
                <FileCodeIcon />
                New Query
                <CommandShortcut>
                  <Shortcut keys={["mod", "t"]} />
                </CommandShortcut>
              </CommandItem>
              <CommandItem onSelect={close}>
                <PlusIcon />
                New Connection
              </CommandItem>
              <CommandItem onSelect={close}>
                <HistoryIcon />
                Query History
              </CommandItem>
              <CommandItem
                onSelect={() => {
                  setTheme("dark");
                  close();
                }}
              >
                <MoonIcon />
                Switch to Dark Theme
              </CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
