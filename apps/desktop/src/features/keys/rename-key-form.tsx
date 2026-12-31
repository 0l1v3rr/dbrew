import { useMemo, useState } from "react";
import { TextField } from "@/components/text-field.tsx";
import type { KeyChange } from "@/features/keys/api.ts";
import { toKeyName } from "@/features/keys/key-change-model.ts";
import { KeyFormDialog, type KeyFormContext } from "@/features/keys/key-form-dialog.tsx";

export type RenameKeyFormProps = KeyFormContext & { name: string };

export function RenameKeyForm({ name, ...context }: RenameKeyFormProps): React.JSX.Element {
  const [to, setTo] = useState(name);
  const change = useMemo((): KeyChange | null => {
    const next = toKeyName(to);
    return to === "" || next === name ? null : { kind: "rename", key: name, to: next };
  }, [name, to]);

  return (
    <KeyFormDialog
      {...context}
      title="Rename Key"
      description="The key keeps its value and its expiry. Programs that use the old name no longer find it."
      actionLabel="Rename Key"
      change={change}
      hint="Enter another name to see the command."
    >
      <TextField
        id="rename-key"
        label="Name"
        className="[&_input]:font-mono"
        value={to}
        onValueChange={setTo}
      />
    </KeyFormDialog>
  );
}
