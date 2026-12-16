import { FormField, type FormFieldProps } from "@/components/form-field.tsx";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.tsx";
import { cn } from "@/lib/utils.ts";

export type SelectFieldItem = { value: string; label: string };

export type SelectFieldProps = Omit<FormFieldProps, "children"> & {
  items: SelectFieldItem[];
  value: string;
  triggerClassName?: string;
  onValueChange: (value: string) => void;
};

export function SelectField({
  id,
  label,
  error,
  description,
  className,
  items,
  value,
  triggerClassName,
  onValueChange,
}: SelectFieldProps): React.JSX.Element {
  return (
    <FormField id={id} label={label} error={error} description={description} className={className}>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => {
          if (next !== null) {
            onValueChange(next);
          }
        }}
      >
        <SelectTrigger id={id} className={cn("w-full", triggerClassName)}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </FormField>
  );
}
