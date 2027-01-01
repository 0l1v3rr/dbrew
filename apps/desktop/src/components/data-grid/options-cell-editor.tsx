import { useEffect, useEffectEvent, useState } from "react";
import type { CellValue } from "@/components/data-grid/types.ts";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.tsx";

export type OptionsCellEditorProps = {
  label: string;
  values: readonly string[];
  value: CellValue;
  nullable: boolean;
  /** The key that opened the editor, to search with. */
  typed: string | undefined;
  onChange: (text: string) => void;
  onSave: (text: string) => void;
  onCancel: () => void;
};

const nullOption = "dbrew:null";

/** What 1 and 0 mean where the database has no type for true and false. */
const meanings: Partial<Record<string, string>> = { "1": "true", "0": "false" };

/** Picks the value of a cell from the ones its column takes. An empty text saves as NULL. */
export function OptionsCellEditor({
  label,
  values,
  value,
  nullable,
  typed,
  onChange,
  onSave,
  onCancel,
}: OptionsCellEditorProps): React.JSX.Element {
  const [search, setSearch] = useState(typed ?? "");
  const options = value === null || values.includes(value) ? values : [value, ...values];
  const onlyBits = values.every((option) => meanings[option] !== undefined);

  const keepValue = useEffectEvent(() => {
    if (typed !== undefined) {
      onChange(value ?? "");
    }
  });
  // The grid takes the typed key for the new text of the cell, and saves it on a click outside.
  useEffect(() => {
    keepValue();
  }, []);

  return (
    <Popover
      open
      onOpenChange={(_open, { reason }) => {
        // The popover keeps this key from the grid, which handles the other ways out.
        if (reason === "escape-key") {
          onCancel();
        }
      }}
    >
      <PopoverTrigger
        nativeButton={false}
        render={<div className="truncate px-2.5 py-1 font-mono" />}
      >
        {value ?? "NULL"}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        finalFocus={false}
        className="click-outside-ignore w-56 gap-0 p-0"
      >
        <Command defaultValue={value ?? nullOption} loop>
          <CommandInput
            aria-label={`Search ${label}`}
            placeholder="Search"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>No such value.</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option}
                  value={option}
                  keywords={onlyBits ? [meanings[option] ?? ""] : undefined}
                  data-checked={option === value}
                  className="font-mono text-[13px]"
                  onSelect={() => {
                    onSave(option);
                  }}
                >
                  <span className="truncate">{option}</span>
                  {onlyBits && (
                    <span className="font-sans text-muted-foreground">{meanings[option]}</span>
                  )}
                </CommandItem>
              ))}
              {nullable && (
                <CommandItem
                  value={nullOption}
                  keywords={["null"]}
                  data-checked={value === null}
                  className="font-mono text-[13px] text-muted-foreground italic"
                  onSelect={() => {
                    onSave("");
                  }}
                >
                  NULL
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
