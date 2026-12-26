import { useMemo } from "react";
import {
  StructureFormDialog,
  type StructureFormContext,
} from "@/features/structure/structure-form-dialog.tsx";
import { type RowEdits, setRolesChange } from "@/features/users/access-model.ts";
import type { DatabaseUser } from "@/features/users/api.ts";
import { OwnUserAlert } from "@/features/users/own-user-alert.tsx";

export type RolesDialogProps = StructureFormContext & {
  user: DatabaseUser;
  edits: RowEdits | undefined;
};

/** Shows the SQL that gives a user the ticked roles and takes the others away, and runs it. */
export function RolesDialog({ user, edits, ...context }: RolesDialogProps): React.JSX.Element {
  const change = useMemo(() => setRolesChange(user, edits), [user, edits]);

  return (
    <StructureFormDialog
      {...context}
      title="Change Roles"
      description={`${user.name} can do what its roles can, from its next login on.`}
      actionLabel="Change Roles"
      change={change}
      hint="The database already has these roles."
    >
      {user.current && <OwnUserAlert>A role it loses takes its permissions along.</OwnUserAlert>}
    </StructureFormDialog>
  );
}
