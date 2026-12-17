import { ArrowDownIcon, ArrowDownUpIcon, ArrowUpIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import type { TableColumn, TableSort } from "@/bindings.gen.ts";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox.tsx";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";

export type TableSortMenuProps = {
  columns: readonly TableColumn[];
  sort: readonly TableSort[];
  disabled?: boolean;
  onApply: (sort: TableSort[]) => void;
};

export function TableSortMenu({
  columns,
  sort,
  disabled = false,
  onApply,
}: TableSortMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<TableSort[]>([]);
  const unused = columns.filter((column) => !draft.some((entry) => entry.column === column.name));

  const replace = (index: number, next: TableSort): void => {
    setDraft((current) => current.map((entry, position) => (position === index ? next : entry)));
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft([...sort]);
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <TooltipIconButton
            label={sort.length > 0 ? `Sort (${String(sort.length)})` : "Sort"}
            size="icon-xs"
            variant={sort.length > 0 ? "secondary" : "ghost"}
            disabled={disabled}
          />
        }
      >
        <ArrowDownUpIcon />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 gap-3 p-3">
        <PopoverHeader>
          <PopoverTitle>Sort</PopoverTitle>
          <PopoverDescription className="text-xs">
            {draft.length === 0
              ? "Nothing is sorted. Rows come in primary key order."
              : "Rows are sorted by the first column, then by the next ones."}
          </PopoverDescription>
        </PopoverHeader>
        {draft.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {draft.map((entry, index) => (
              <li key={entry.column} className="flex items-center gap-1.5">
                <Combobox
                  items={[entry.column, ...unused.map((column) => column.name)]}
                  value={entry.column}
                  onValueChange={(column) => {
                    if (column !== null) {
                      replace(index, { ...entry, column });
                    }
                  }}
                >
                  <ComboboxInput
                    aria-label={`Sort column ${String(index + 1)}`}
                    className="h-7 min-w-0 flex-1 *:data-[slot=input-group-control]:font-mono *:data-[slot=input-group-control]:text-xs"
                  />
                  <ComboboxContent>
                    <ComboboxEmpty>No columns found.</ComboboxEmpty>
                    <ComboboxList>
                      {(name: string) => (
                        <ComboboxItem key={name} value={name} className="font-mono text-xs">
                          {name}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-20 justify-start"
                  aria-label={`${entry.column}: ${entry.descending ? "descending" : "ascending"}`}
                  onClick={() => {
                    replace(index, { ...entry, descending: !entry.descending });
                  }}
                >
                  {entry.descending ? (
                    <ArrowDownIcon data-icon="inline-start" />
                  ) : (
                    <ArrowUpIcon data-icon="inline-start" />
                  )}
                  {entry.descending ? "DESC" : "ASC"}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground"
                  aria-label={`Remove ${entry.column}`}
                  onClick={() => {
                    setDraft((current) => current.filter((_, position) => position !== index));
                  }}
                >
                  <XIcon />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={unused.length === 0}
            onClick={() => {
              const column = unused[0]?.name;
              if (column !== undefined) {
                setDraft((current) => [...current, { column, descending: false }]);
              }
            }}
          >
            <PlusIcon data-icon="inline-start" />
            Add Column
          </Button>
          <Button
            size="sm"
            className="ml-auto"
            onClick={() => {
              onApply(draft);
              setOpen(false);
            }}
          >
            Apply
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
