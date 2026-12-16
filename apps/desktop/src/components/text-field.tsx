import { FormField, type FormFieldProps } from "@/components/form-field.tsx";
import { Input } from "@/components/ui/input.tsx";

export type TextFieldProps = Omit<FormFieldProps, "children"> &
  Omit<React.ComponentProps<typeof Input>, "id" | "value" | "onChange" | "className"> & {
    value: string;
    onValueChange: (value: string) => void;
  };

export function TextField({
  id,
  label,
  error,
  description,
  className,
  value,
  onValueChange,
  ...props
}: TextFieldProps): React.JSX.Element {
  return (
    <FormField id={id} label={label} error={error} description={description} className={className}>
      <Input
        id={id}
        value={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          onValueChange(event.target.value);
        }}
        {...props}
      />
    </FormField>
  );
}
