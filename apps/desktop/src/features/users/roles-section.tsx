import { UsersIcon } from "lucide-react";
import { useState } from "react";
import type { StructureChange } from "@/bindings.gen.ts";
import { TableBody, TableCell, TableHead, TableRow } from "@/components/ui/table.tsx";
import { SectionEmpty } from "@/features/structure/section-empty.tsx";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { StructureTable } from "@/features/structure/structure-table.tsx";
import { countEdits, type Edits, noEdits, withEdit } from "@/features/users/access-model.ts";
import type { DatabaseUser } from "@/features/users/api.ts";
import { GrantCheckbox } from "@/features/users/grant-checkbox.tsx";
import { PendingBar } from "@/features/users/pending-bar.tsx";
import { RolesDialog } from "@/features/users/roles-dialog.tsx";
import { cn } from "@/lib/utils.ts";

export type RolesSectionProps = {
  connectionId: string;
  production: boolean;
  user: DatabaseUser;
  users: readonly DatabaseUser[];
  edits: Edits;
  onEditsChange: (update: (edits: Edits) => Edits) => void;
  onRun: (change: StructureChange, sql: string) => Promise<void>;
};

/** The roles of the server, ticked where the user has them. */
export function RolesSection({
  connectionId,
  production,
  user,
  users,
  edits,
  onEditsChange,
  onRun,
}: RolesSectionProps): React.JSX.Element {
  const [reviewing, setReviewing] = useState(false);
  const own = edits.get(user.id);
  const roles = users.filter(
    (entry) => entry.id !== user.id && (entry.role || user.memberOf.includes(entry.id)),
  );

  if (roles.length === 0) {
    return (
      <SectionEmpty
        icon={<UsersIcon />}
        title="No Roles"
        description="A role is a set of permissions to give to several users. Create one with New User."
      />
    );
  }

  return (
    <>
      <StructureTable aria-label="Member Of">
        <StructureHeader>
          <TableHead aria-label="Member" className="min-w-10" />
          <TableHead>Role</TableHead>
          <TableHead>Description</TableHead>
        </StructureHeader>
        <TableBody>
          {roles.map((role) => {
            const saved = user.memberOf.includes(role.id);
            const comment = role.properties.find((property) => property.label === "Comment");
            return (
              <TableRow key={role.id}>
                <TableCell
                  title={role.canGrant ? undefined : "Your database user may not give this role"}
                  className={cn(own?.has(role.id) && "bg-warning/15")}
                >
                  <GrantCheckbox
                    label={`Member of ${role.name}`}
                    checked={own?.get(role.id) ?? saved}
                    disabled={!role.canGrant}
                    onCheckedChange={(value) => {
                      onEditsChange((current) => withEdit(current, user.id, role.id, value, saved));
                    }}
                  />
                </TableCell>
                <TableCell className="pr-6">{role.name}</TableCell>
                <TableCell className="font-sans text-muted-foreground">
                  {comment?.value ?? (role.system ? "Comes with the server" : "")}
                </TableCell>
                <TableCell />
              </TableRow>
            );
          })}
        </TableBody>
      </StructureTable>
      <PendingBar
        hint="The user can do what its roles can."
        count={countEdits(edits)}
        onReview={() => {
          setReviewing(true);
        }}
        onCancel={() => {
          onEditsChange(() => noEdits);
        }}
      />
      {reviewing && (
        <RolesDialog
          connectionId={connectionId}
          production={production}
          user={user}
          edits={own}
          onRun={onRun}
          onClose={() => {
            setReviewing(false);
          }}
        />
      )}
    </>
  );
}
