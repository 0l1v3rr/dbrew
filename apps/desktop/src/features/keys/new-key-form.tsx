import { useMemo, useState } from "react";
import { FormField } from "@/components/form-field.tsx";
import { SelectField } from "@/components/select-field.tsx";
import { TextField } from "@/components/text-field.tsx";
import { Textarea } from "@/components/ui/textarea.tsx";
import type { KeyChange } from "@/features/keys/api.ts";
import { ExpiryFields } from "@/features/keys/expiry-fields.tsx";
import {
  newKeyFields,
  type NewKeyKind,
  noExpiry,
  toKeyName,
  toSeconds,
} from "@/features/keys/key-change-model.ts";
import { KeyFormDialog, type KeyFormContext } from "@/features/keys/key-form-dialog.tsx";
import { keyKinds } from "@/features/keys/key-kinds.ts";

const kinds: NewKeyKind[] = ["string", "json", "hash", "list", "set", "sortedSet"];
const mono = "[&_input]:font-mono";

export function NewKeyForm(context: KeyFormContext): React.JSX.Element {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<NewKeyKind>("string");
  const [values, setValues] = useState(["", ""]);
  const [expiry, setExpiry] = useState(noExpiry);
  const fields = newKeyFields[kind];
  const text = kind === "string" || kind === "json";

  const change = useMemo((): KeyChange | null => {
    const seconds = toSeconds(expiry);
    if (name === "" || seconds === undefined) {
      return null;
    }
    return {
      kind: "create",
      key: toKeyName(name),
      keyKind: kind,
      values: values.slice(0, newKeyFields[kind].length),
      seconds,
    };
  }, [name, kind, values, expiry]);

  const setValue = (index: number, value: string): void => {
    setValues((current) => current.map((entry, at) => (at === index ? value : entry)));
  };

  return (
    <KeyFormDialog
      {...context}
      title="New Key"
      description={
        text ? "A new key with its value." : "A new key with its first entry. Add more in the grid."
      }
      actionLabel="Create Key"
      change={change}
      hint="Enter a name to see the commands."
    >
      <TextField
        id="new-key-name"
        label="Name"
        placeholder="shop:cart:1"
        className={mono}
        value={name}
        onValueChange={setName}
      />
      <SelectField
        id="new-key-type"
        label="Type"
        items={kinds.map((value) => ({ value, label: keyKinds[value].label }))}
        value={kind}
        onValueChange={(next) => {
          setKind(kinds.find((entry) => entry === next) ?? kind);
        }}
      />
      {fields.map((label, index) =>
        text ? (
          <FormField key={label} id="new-key-text" label={label}>
            <Textarea
              id="new-key-text"
              className="max-h-60 font-mono text-[13px] md:text-[13px]"
              spellCheck={false}
              value={values[index] ?? ""}
              onChange={(event) => {
                setValue(index, event.target.value);
              }}
            />
          </FormField>
        ) : (
          <TextField
            key={label}
            id={`new-key-value-${String(index)}`}
            label={label}
            className={mono}
            value={values[index] ?? ""}
            onValueChange={(value) => {
              setValue(index, value);
            }}
          />
        ),
      )}
      <ExpiryFields value={expiry} onValueChange={setExpiry} />
    </KeyFormDialog>
  );
}
