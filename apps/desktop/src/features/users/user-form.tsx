import { useMemo, useState } from "react";
import { DateField } from "@/components/date-field.tsx";
import { NewPasswordField } from "@/components/new-password-field.tsx";
import { SelectField } from "@/components/select-field.tsx";
import { SwitchField } from "@/components/switch-field.tsx";
import { TextField } from "@/components/text-field.tsx";
import {
  StructureFormDialog,
  type StructureFormContext,
} from "@/features/structure/structure-form-dialog.tsx";
import type { DatabaseUser, UserSupport } from "@/features/users/api.ts";
import { OwnUserAlert } from "@/features/users/own-user-alert.tsx";
import {
  createUserChange,
  editUserChange,
  emptyUser,
  limitError,
  toUserDraft,
  type UserDraft,
} from "@/features/users/user-form-model.ts";

export type UserFormProps = StructureFormContext & {
  /** The user to edit; left out for a new one. */
  user?: DatabaseUser;
  support: UserSupport;
};

const kinds = [
  { value: "user", label: "User" },
  { value: "role", label: "Role" },
];

export function UserForm({ user, support, ...context }: UserFormProps): React.JSX.Element {
  const [draft, setDraft] = useState<UserDraft>(() => (user ? toUserDraft(user) : emptyUser));
  const change = useMemo(
    () => (user ? editUserChange(user, draft, support) : createUserChange(draft, support)),
    [user, draft, support],
  );
  const set = (values: Partial<UserDraft>): void => {
    setDraft((current) => ({ ...current, ...values }));
  };
  // A new role is a name and nothing else. One that exists can be made to log in.
  const bare = user === undefined && draft.role;

  return (
    <StructureFormDialog
      {...context}
      title={user ? `Edit ${user.name}` : "New User"}
      description={
        user
          ? "Changes only what you edit here. Permissions and roles stay as they are."
          : "A new user can do nothing until you give it permissions or a role."
      }
      actionLabel={user ? "Save" : bare ? "Create Role" : "Create User"}
      change={change}
      hint={
        user
          ? "Change something to see the SQL."
          : bare
            ? "Name the role to see the SQL."
            : "Enter a name and a password to see the SQL."
      }
    >
      {user?.current && (
        <OwnUserAlert>
          After a new name or password, edit the connection too, or it cannot log in again.
        </OwnUserAlert>
      )}
      {!user && (
        <SelectField
          id="user-kind"
          label="Type"
          items={kinds}
          value={draft.role ? "role" : "user"}
          onValueChange={(kind) => {
            set({ role: kind === "role" });
          }}
          description={
            draft.role
              ? "A set of permissions to give to several users. Nobody logs in with it."
              : "Somebody or something that logs in."
          }
        />
      )}
      <div
        className={
          support.hosts && !bare ? "grid items-start gap-4 sm:grid-cols-[1fr_10rem]" : "contents"
        }
      >
        <TextField
          id="user-name"
          label="Name"
          className="[&_input]:font-mono"
          value={draft.name}
          onValueChange={(name) => {
            set({ name });
          }}
        />
        {support.hosts && !bare && (
          <TextField
            id="user-host"
            label="From Host"
            description="% is anywhere."
            className="[&_input]:font-mono"
            value={draft.host}
            onValueChange={(host) => {
              set({ host });
            }}
          />
        )}
      </div>
      {!bare && (
        <>
          <NewPasswordField
            id="user-password"
            label={user ? "New Password" : "Password"}
            description={
              user
                ? "Empty keeps the one it has. The SQL below never shows it."
                : "Copy it now: nobody can read it later. The SQL below never shows it."
            }
            value={draft.password}
            onValueChange={(password) => {
              set({ password });
            }}
          />
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <TextField
              id="user-limit"
              label="Connection Limit"
              description="At the same time. Empty for no limit."
              inputMode="numeric"
              error={limitError(draft.connectionLimit)}
              value={draft.connectionLimit}
              onValueChange={(connectionLimit) => {
                set({ connectionLimit });
              }}
            />
            {support.expiry && (
              <DateField
                id="user-expires"
                label="Password Expires"
                emptyLabel="No Expiration"
                description="Stops working when this day starts."
                value={draft.expires}
                onValueChange={(expires) => {
                  set({ expires });
                }}
              />
            )}
          </div>
          <SwitchField
            label="Can Log In"
            checked={draft.canLogIn}
            onCheckedChange={(canLogIn) => {
              set({ canLogIn });
            }}
          />
          <SwitchField
            label="Create Databases"
            description={support.hosts ? "And tables in every database (CREATE)." : undefined}
            checked={draft.createDatabases}
            onCheckedChange={(createDatabases) => {
              set({ createDatabases });
            }}
          />
          <SwitchField
            label="Manage Users"
            description="Create, change and drop other users."
            checked={draft.createUsers}
            onCheckedChange={(createUsers) => {
              set({ createUsers });
            }}
          />
          {support.superuser && (
            <SwitchField
              label="Superuser"
              description="May do everything. No permission is checked."
              checked={draft.superuser}
              onCheckedChange={(superuser) => {
                set({ superuser });
              }}
            />
          )}
        </>
      )}
    </StructureFormDialog>
  );
}
