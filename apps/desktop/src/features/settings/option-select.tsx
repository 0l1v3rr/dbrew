import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";

export type OptionSelectProps = {
  label: string;
  options: { label: string; value: string }[];
  defaultValue: string;
};

export function OptionSelect({
  label,
  options,
  defaultValue,
}: OptionSelectProps): React.JSX.Element {
  return (
    <Select items={options} defaultValue={defaultValue}>
      <SelectTrigger size="sm" aria-label={label} className="min-w-28">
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
