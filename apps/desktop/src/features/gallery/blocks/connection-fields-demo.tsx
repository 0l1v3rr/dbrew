import { useState } from "react";
import type { Field } from "@/bindings.gen.ts";
import { FormSection } from "@/components/form-section.tsx";
import { ConnectionField } from "@/features/connection-dialog/connection-field.tsx";
import type { FieldDraft } from "@/features/connection-dialog/connection-draft.ts";

function field(key: string, label: string, kind: Field["kind"], hint?: string): Field {
  return { key, label, kind, required: false, placeholder: null, hint: hint ?? null };
}

const fields: Field[] = [
  field("warehouse", "Warehouse", { type: "text", default: "" }, "A text field with a hint."),
  field("fetchSize", "Fetch Size", { type: "number", default: 500, min: 1, max: 1000 }),
  field("sslMode", "SSL Mode", {
    type: "choice",
    default: "verify-full",
    options: [
      { value: "disable", label: "Disable" },
      { value: "require", label: "Require" },
      { value: "verify-full", label: "Verify Full" },
    ],
  }),
  field("caFile", "CA Certificate", { type: "file" }),
  field("readOnly", "Read Only", { type: "toggle", default: true }, "Refuse writes."),
  field("token", "Access Token", { type: "secret" }),
];

const initial: Record<string, FieldDraft> = {
  warehouse: "COMPUTE_WH",
  fetchSize: "5000",
  sslMode: "verify-full",
  caFile: "~/certs/ca.pem",
  readOnly: true,
  token: "",
};

export function ConnectionFieldsDemo(): React.JSX.Element {
  const [values, setValues] = useState(initial);
  const [save, setSave] = useState(true);

  return (
    <div className="max-w-2xl">
      <FormSection title="Options">
        {fields.map((entry) => (
          <ConnectionField
            key={entry.key}
            field={entry}
            value={values[entry.key]}
            error={entry.key === "fetchSize" ? "Use 1 to 1000." : undefined}
            secret={{ save, alreadySaved: true, onSaveChange: setSave }}
            onValueChange={(value) => {
              setValues({ ...values, [entry.key]: value });
            }}
          />
        ))}
      </FormSection>
    </div>
  );
}
