import { useState } from "react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command.tsx";
import { searchItems, type Searchable } from "@/features/command-palette/search-items.ts";

export type PaletteItem = Searchable & {
  id: string;
  icon: React.ReactNode;
  /** On the right: a badge or a shortcut. */
  trailing?: React.ReactNode;
  onSelect: () => void;
};

export type PaletteGroup = {
  heading: string;
  items: readonly PaletteItem[];
};

export type CommandPaletteProps = {
  open: boolean;
  groups: readonly PaletteGroup[];
  onOpenChange: (open: boolean) => void;
};

const shownAtFirst = 6;
const shownMatches = 30;

export function CommandPalette({
  open,
  groups,
  onOpenChange,
}: CommandPaletteProps): React.JSX.Element {
  const [query, setQuery] = useState("");
  const limit = query.trim() === "" ? shownAtFirst : shownMatches;
  const shown = groups
    .map((group) => ({ ...group, items: searchItems(group.items, query, limit) }))
    .filter((group) => group.items.length > 0);

  return (
    <CommandDialog
      open={open}
      description="Jump to a table, a connection or an open tab, or run a command."
      className="sm:max-w-xl"
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(next) => {
        if (!next) {
          setQuery("");
        }
      }}
    >
      <Command shouldFilter={false} loop>
        <CommandInput
          value={query}
          placeholder="Jump to a table, connection or tab"
          onValueChange={setQuery}
        />
        <CommandList className="max-h-96">
          <CommandEmpty>Nothing found. Only open connections show their tables.</CommandEmpty>
          {shown.map((group) => (
            <CommandGroup key={group.heading} heading={group.heading}>
              {group.items.map((item) => (
                <CommandItem
                  key={item.id}
                  value={item.id}
                  className="text-[13px]"
                  onSelect={() => {
                    onOpenChange(false);
                    item.onSelect();
                  }}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                  {item.detail && (
                    <span className="truncate text-xs text-muted-foreground">{item.detail}</span>
                  )}
                  <CommandShortcut className="flex shrink-0 tracking-normal">
                    {item.trailing}
                  </CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
