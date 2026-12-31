import { SelectField } from "@/components/select-field.tsx";
import { TextField } from "@/components/text-field.tsx";
import { type Expiry, expiryUnits, toSeconds } from "@/features/keys/key-change-model.ts";

export type ExpiryFieldsProps = {
  value: Expiry;
  onValueChange: (value: Expiry) => void;
};

/** After how long a key expires: a number and its unit, or nothing for never. */
export function ExpiryFields({ value, onValueChange }: ExpiryFieldsProps): React.JSX.Element {
  return (
    <div className="grid grid-cols-2 items-start gap-4">
      <TextField
        id="key-expiry"
        label="Expires After"
        placeholder="Never"
        inputMode="numeric"
        value={value.amount}
        error={toSeconds(value) === undefined ? "Use a whole number above 0." : undefined}
        onValueChange={(amount) => {
          onValueChange({ ...value, amount });
        }}
      />
      <SelectField
        id="key-expiry-unit"
        label="Unit"
        items={expiryUnits}
        value={value.unit}
        onValueChange={(unit) => {
          onValueChange({ ...value, unit });
        }}
      />
    </div>
  );
}
