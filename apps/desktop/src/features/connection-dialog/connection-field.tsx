import type { Field } from "@/bindings.gen.ts";
import { SecretField } from "@/components/secret-field.tsx";
import { SelectField } from "@/components/select-field.tsx";
import { SwitchField } from "@/components/switch-field.tsx";
import { TextField } from "@/components/text-field.tsx";
import { type FieldDraft, secretHint } from "@/features/connection-dialog/connection-draft.ts";
import { PathField } from "@/features/connection-dialog/path-field.tsx";

export type SecretState = {
  save: boolean;
  alreadySaved: boolean;
  onSaveChange: (save: boolean) => void;
};

export type ConnectionFieldProps = {
  field: Field;
  value: FieldDraft | undefined;
  error?: string;
  secret?: SecretState;
  onValueChange: (value: FieldDraft) => void;
};

export function ConnectionField({
  field,
  value,
  error,
  secret,
  onValueChange,
}: ConnectionFieldProps): React.JSX.Element {
  const id = `field-${field.key}`;
  const text = typeof value === "string" ? value : "";
  const common = {
    id,
    label: field.label,
    error,
    description: field.hint ?? undefined,
    value: text,
    onValueChange,
  };
  const { kind } = field;

  switch (kind.type) {
    case "text":
      return <TextField {...common} placeholder={field.placeholder ?? undefined} />;
    case "number":
      return (
        <TextField {...common} inputMode="numeric" placeholder={field.placeholder ?? undefined} />
      );
    case "file":
      return (
        <PathField
          {...common}
          pickerTitle={`Choose ${field.label}`}
          placeholder={field.placeholder ?? undefined}
        />
      );
    case "choice":
      return <SelectField {...common} items={kind.options} triggerClassName="sm:w-56" />;
    case "toggle":
      return (
        <SwitchField
          label={field.label}
          description={field.hint ?? undefined}
          checked={value === true}
          onCheckedChange={onValueChange}
        />
      );
    case "secret": {
      const save = secret?.save ?? true;
      const alreadySaved = secret?.alreadySaved ?? false;
      return (
        <SecretField
          id={id}
          label={field.label}
          value={text}
          saveLabel={`Save ${field.label}`}
          save={save}
          description={
            save && !alreadySaved && field.hint ? field.hint : secretHint(save, alreadySaved)
          }
          onValueChange={onValueChange}
          onSaveChange={(checked) => {
            secret?.onSaveChange(checked);
          }}
        />
      );
    }
  }
}
