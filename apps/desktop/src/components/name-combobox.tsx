import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox.tsx";
import { cn } from "@/lib/utils.ts";

export type NameComboboxProps = {
  id?: string;
  label: string;
  names: readonly string[];
  value: string | null;
  placeholder?: string;
  empty: string;
  className?: string;
  onValueChange: (name: string) => void;
};

/** Picks one name of the database (a column, a table) from a list that can be searched. */
export function NameCombobox({
  id,
  label,
  names,
  value,
  placeholder,
  empty,
  className,
  onValueChange,
}: NameComboboxProps): React.JSX.Element {
  return (
    <Combobox
      items={names}
      value={value}
      onValueChange={(name) => {
        if (name !== null) {
          onValueChange(name);
        }
      }}
    >
      <ComboboxInput
        id={id}
        aria-label={label}
        placeholder={placeholder}
        className={cn(
          "h-7 min-w-0 flex-1 *:data-[slot=input-group-control]:font-mono *:data-[slot=input-group-control]:text-xs",
          className,
        )}
      />
      <ComboboxContent>
        <ComboboxEmpty>{empty}</ComboboxEmpty>
        <ComboboxList>
          {(name: string) => (
            <ComboboxItem key={name} value={name} className="font-mono text-xs">
              {name}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
