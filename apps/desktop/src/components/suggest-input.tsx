import { Autocomplete } from "@base-ui/react/autocomplete";
import { Input } from "@/components/ui/input.tsx";

export type SuggestInputProps = Omit<React.ComponentProps<typeof Input>, "value" | "onChange"> & {
  suggestions: readonly string[];
  value: string;
  onValueChange: (value: string) => void;
};

/** A text input that suggests values and takes any other. */
export function SuggestInput({
  suggestions,
  value,
  onValueChange,
  ...props
}: SuggestInputProps): React.JSX.Element {
  // A value that was picked would hide every other suggestion.
  const query = suggestions.includes(value) ? "" : value.trim().toLowerCase();

  return (
    <Autocomplete.Root
      items={suggestions}
      filteredItems={suggestions.filter((entry) => entry.toLowerCase().includes(query))}
      value={value}
      openOnInputClick
      onValueChange={(next) => {
        onValueChange(next);
      }}
    >
      <Autocomplete.Input render={<Input spellCheck={false} {...props} />} />
      <Autocomplete.Portal>
        <Autocomplete.Positioner align="start" sideOffset={6} className="isolate z-50">
          <Autocomplete.Popup className="max-h-(--available-height) w-(--anchor-width) min-w-40 overflow-hidden rounded-md bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 data-empty:hidden">
            <Autocomplete.List className="no-scrollbar max-h-60 overflow-y-auto p-1">
              {(entry: string) => (
                <Autocomplete.Item
                  key={entry}
                  value={entry}
                  className="rounded-sm px-2 py-1.5 font-mono text-xs outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  {entry}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  );
}
