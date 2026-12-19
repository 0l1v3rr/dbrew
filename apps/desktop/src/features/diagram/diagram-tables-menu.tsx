import { Table2Icon } from "lucide-react";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";
import type { DiagramTable } from "@/features/diagram/diagram-model.ts";

export type DiagramTablesMenuProps = {
  tables: readonly DiagramTable[];
  hiddenTables: readonly string[];
  onChange: (hiddenTables: string[]) => void;
};

function matchesName(_id: string, search: string, keywords: string[] = []): number {
  const text = search.trim().toLowerCase();
  return keywords.some((keyword) => keyword.toLowerCase().includes(text)) ? 1 : 0;
}

export function DiagramTablesMenu({
  tables,
  hiddenTables,
  onChange,
}: DiagramTablesMenuProps): React.JSX.Element {
  const hidden = new Set(hiddenTables);
  const hiddenCount = tables.filter((table) => hidden.has(table.id)).length;
  const schemas = [...new Set(tables.map((table) => table.schema))];

  return (
    <Popover>
      <PopoverTrigger
        render={
          <TooltipIconButton
            label={hiddenCount > 0 ? `Tables (${String(hiddenCount)} hidden)` : "Tables"}
            size="icon-xs"
            variant={hiddenCount > 0 ? "secondary" : "ghost"}
            disabled={tables.length === 0}
          />
        }
      >
        <Table2Icon />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 gap-0 p-0">
        <Command label="Search tables" filter={matchesName}>
          <CommandInput placeholder="Search tables" />
          <CommandList>
            <CommandEmpty>No tables found.</CommandEmpty>
            {schemas.map((schema) => (
              <CommandGroup key={schema ?? ""} heading={schema ?? undefined}>
                {tables
                  .filter((table) => table.schema === schema)
                  .map((table) => (
                    <CommandItem
                      key={table.id}
                      value={table.id}
                      keywords={[table.name]}
                      data-checked={!hidden.has(table.id)}
                      onSelect={() => {
                        onChange(
                          hidden.has(table.id)
                            ? hiddenTables.filter((id) => id !== table.id)
                            : [...hiddenTables, table.id],
                        );
                      }}
                    >
                      <span className="truncate font-mono text-xs">{table.name}</span>
                    </CommandItem>
                  ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
        <div className="flex items-center gap-2 border-t p-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={hiddenCount === tables.length}
            onClick={() => {
              onChange(tables.map((table) => table.id));
            }}
          >
            Hide All
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            disabled={hiddenCount === 0}
            onClick={() => {
              onChange([]);
            }}
          >
            Show All
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
