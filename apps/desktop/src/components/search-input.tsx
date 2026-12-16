import { SearchIcon } from "lucide-react";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group.tsx";
import { cn } from "@/lib/utils.ts";

export type SearchInputProps = {
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  label: string;
  className?: string;
};

export function SearchInput({
  value,
  onValueChange,
  placeholder,
  label,
  className,
}: SearchInputProps): React.JSX.Element {
  return (
    <InputGroup
      className={cn(
        "h-9 border-transparent shadow-none hover:bg-sidebar-accent/60 has-[input:focus-visible]:bg-sidebar-accent/60 dark:bg-transparent dark:hover:bg-sidebar-accent/60",
        className,
      )}
    >
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        placeholder={placeholder}
        aria-label={label}
        value={value}
        onChange={(event) => {
          onValueChange(event.target.value);
        }}
      />
    </InputGroup>
  );
}
