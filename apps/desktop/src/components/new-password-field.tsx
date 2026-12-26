import { CopyIcon, DicesIcon } from "lucide-react";
import { useState } from "react";
import { FormField, type FormFieldProps } from "@/components/form-field.tsx";
import { PasswordInput } from "@/components/password-input.tsx";
import { InputGroupButton } from "@/components/ui/input-group.tsx";
import { copyText } from "@/lib/copy-text.ts";
import { generatePassword } from "@/lib/generate-password.ts";

export type NewPasswordFieldProps = Omit<FormFieldProps, "children"> & {
  value: string;
  onValueChange: (value: string) => void;
};

/** A password someone makes up: typed, or generated, shown and ready to copy. */
export function NewPasswordField({
  id,
  value,
  onValueChange,
  ...field
}: NewPasswordFieldProps): React.JSX.Element {
  const [generated, setGenerated] = useState(0);

  return (
    <FormField id={id} {...field}>
      <PasswordInput
        key={generated}
        id={id}
        className="font-mono"
        spellCheck={false}
        defaultVisible={generated > 0}
        value={value}
        onChange={(event) => {
          onValueChange(event.target.value);
        }}
        actions={
          <>
            <InputGroupButton
              size="xs"
              onClick={() => {
                onValueChange(generatePassword());
                setGenerated((count) => count + 1);
              }}
            >
              <DicesIcon data-icon="inline-start" />
              Generate
            </InputGroupButton>
            <InputGroupButton
              size="icon-xs"
              aria-label="Copy Password"
              disabled={value === ""}
              onClick={() => {
                void copyText(value, "the password");
              }}
            >
              <CopyIcon />
            </InputGroupButton>
          </>
        }
      />
    </FormField>
  );
}
