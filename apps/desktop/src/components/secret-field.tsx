import { FormField } from "@/components/form-field.tsx";
import { PasswordInput } from "@/components/password-input.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Field, FieldLabel } from "@/components/ui/field.tsx";

export type SecretFieldProps = {
  id: string;
  label: string;
  value: string;
  saveLabel: string;
  save: boolean;
  description?: React.ReactNode;
  onValueChange: (value: string) => void;
  onSaveChange: (save: boolean) => void;
};

export function SecretField({
  id,
  label,
  value,
  saveLabel,
  save,
  description,
  onValueChange,
  onSaveChange,
}: SecretFieldProps): React.JSX.Element {
  return (
    <FormField id={id} label={label} description={description}>
      <PasswordInput
        id={id}
        value={value}
        disabled={!save}
        onChange={(event) => {
          onValueChange(event.target.value);
        }}
      />
      <Field orientation="horizontal" className="w-fit gap-2">
        <Checkbox id={`${id}-save`} checked={save} onCheckedChange={onSaveChange} />
        <FieldLabel htmlFor={`${id}-save`} className="font-normal">
          {saveLabel}
        </FieldLabel>
      </Field>
    </FormField>
  );
}
