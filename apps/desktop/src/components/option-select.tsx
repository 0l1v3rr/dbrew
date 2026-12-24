import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { cn } from "@/lib/utils.ts";

export type OptionSelectProps = {
  label: string;
  options: { label: string; value: string }[];
  value: string;
  icon?: React.ReactNode;
  onValueChange: (value: string) => void;
  className?: string;
};

export function OptionSelect({
  label,
  options,
  value,
  icon,
  onValueChange,
  className,
}: OptionSelectProps): React.JSX.Element {
  return (
    <Select
      items={options}
      value={value}
      onValueChange={(next) => {
        if (next !== null) {
          onValueChange(next);
        }
      }}
    >
      <SelectTrigger size="sm" aria-label={label} className={cn("min-w-28", className)}>
        {icon}
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
