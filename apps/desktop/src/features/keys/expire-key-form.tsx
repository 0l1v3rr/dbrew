import { useMemo, useState } from "react";
import type { KeyChange } from "@/features/keys/api.ts";
import { ExpiryFields } from "@/features/keys/expiry-fields.tsx";
import { noExpiry, toSeconds } from "@/features/keys/key-change-model.ts";
import { KeyFormDialog, type KeyFormContext } from "@/features/keys/key-form-dialog.tsx";

export type ExpireKeyFormProps = KeyFormContext & { name: string };

export function ExpireKeyForm({ name, ...context }: ExpireKeyFormProps): React.JSX.Element {
  const [expiry, setExpiry] = useState(noExpiry);
  const change = useMemo((): KeyChange | null => {
    const seconds = toSeconds(expiry);
    return seconds === undefined ? null : { kind: "expire", key: name, seconds };
  }, [name, expiry]);

  return (
    <KeyFormDialog
      {...context}
      title="Set Expiry"
      description={`When Redis deletes ${name}, counted from now. Leave the number out to keep the key until someone deletes it.`}
      actionLabel="Set Expiry"
      change={change}
      hint="Enter a whole number to see the command."
    >
      <ExpiryFields value={expiry} onValueChange={setExpiry} />
    </KeyFormDialog>
  );
}
