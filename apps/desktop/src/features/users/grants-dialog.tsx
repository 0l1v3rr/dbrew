import { useMemo, useState } from "react";
import type { StructureChange } from "@/bindings.gen.ts";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Field, FieldLabel } from "@/components/ui/field.tsx";
import {
  StructureFormDialog,
  type StructureFormContext,
} from "@/features/structure/structure-form-dialog.tsx";
import { type Edits, gatedUsers, grantChanges } from "@/features/users/access-model.ts";
import type { AccessGrid } from "@/features/users/api.ts";
import { OwnUserAlert } from "@/features/users/own-user-alert.tsx";

export type GrantsDialogProps = StructureFormContext & {
  grid: AccessGrid;
  edits: Edits;
};

/** Shows the SQL of the permissions that were ticked, and runs it. */
export function GrantsDialog({ grid, edits, ...context }: GrantsDialogProps): React.JSX.Element {
  const [openGate, setOpenGate] = useState(true);
  const changes = useMemo(() => grantChanges(grid, edits), [grid, edits]);
  const gated = useMemo(() => gatedUsers(grid, changes), [grid, changes]);
  const own = changes.some(
    (change) => !change.grant && grid.rows.some((row) => row.current && row.user === change.user),
  );
  const change = useMemo<StructureChange | null>(
    () =>
      changes.length === 0
        ? null
        : {
            kind: "access",
            change: { kind: "setGrants", changes, openGate: openGate && gated.size > 0 },
          },
    [changes, openGate, gated],
  );

  return (
    <StructureFormDialog
      {...context}
      title="Change Permissions"
      description="Read what will run. A permission that also comes from a role or a wider grant stays."
      actionLabel="Change Permissions"
      change={change}
      hint="The database already has these permissions."
    >
      {own && <OwnUserAlert>You are taking permissions away from it.</OwnUserAlert>}
      {gated.size > 0 && (
        <Field orientation="horizontal">
          <Checkbox id="grants-open-gate" checked={openGate} onCheckedChange={setOpenGate} />
          <FieldLabel htmlFor="grants-open-gate" className="font-normal">
            <span>
              Also let {gated.size === 1 ? "the user" : "these users"} into the schema{" "}
              <span className="font-mono">{grid.gate}</span> (USAGE). Without it they cannot reach
              its tables.
            </span>
          </FieldLabel>
        </Field>
      )}
    </StructureFormDialog>
  );
}
