import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Field, FieldLabel } from "@/components/ui/field.tsx";

export type SaveSecretCheckboxProps = {
  id: string;
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

export function SaveSecretCheckbox({
  id,
  label,
  checked,
  onCheckedChange,
}: SaveSecretCheckboxProps): React.JSX.Element {
  return (
    <Field orientation="horizontal" className="w-fit gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={onCheckedChange} />
      <FieldLabel htmlFor={id} className="font-normal">
        {label}
      </FieldLabel>
    </Field>
  );
}
