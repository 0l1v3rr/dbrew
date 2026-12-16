import { useId } from "react";
import type { FormFieldProps } from "@/components/form-field.tsx";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field.tsx";
import { Switch } from "@/components/ui/switch.tsx";

export type SwitchFieldProps = Pick<FormFieldProps, "label" | "description" | "className"> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

export function SwitchField({
  label,
  description,
  className,
  checked,
  onCheckedChange,
}: SwitchFieldProps): React.JSX.Element {
  const id = useId();
  return (
    <Field orientation="horizontal" className={className}>
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {description && <FieldDescription>{description}</FieldDescription>}
      </FieldContent>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </Field>
  );
}
