import { FolderIcon } from "lucide-react";
import { useCallback, useState } from "react";
import type { StructureChange } from "@/bindings.gen.ts";
import { OptionSelect } from "@/components/option-select.tsx";
import { SearchInput } from "@/components/search-input.tsx";
import type { SchemaNode } from "@/features/connections/types.ts";
import { type Section, SectionTabs } from "@/features/structure/section-tabs.tsx";
import type { Edits } from "@/features/users/access-model.ts";
import { type DatabaseUser, loadUserAccess } from "@/features/users/api.ts";
import { PermissionsPanel } from "@/features/users/permissions-panel.tsx";
import { RolesSection } from "@/features/users/roles-section.tsx";
import { type EditsStore, grantsKey, rolesKey } from "@/features/users/use-edits.ts";
import { UserSettingsSection } from "@/features/users/user-settings-section.tsx";

export type UserSection = "permissions" | "memberOf" | "settings";

export type UserPageProps = {
  connectionId: string;
  production: boolean;
  user: DatabaseUser;
  users: readonly DatabaseUser[];
  schemas: readonly SchemaNode[];
  reloads: number;
  edits: EditsStore;
  onRun: (change: StructureChange, sql: string) => Promise<void>;
};

export function UserPage({
  connectionId,
  production,
  user,
  users,
  schemas,
  reloads,
  edits,
  onRun,
}: UserPageProps): React.JSX.Element {
  const [section, setSection] = useState<UserSection>("permissions");
  const [picked, setPicked] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const schema = schemas.find((node) => node.id === picked) ?? schemas[0];
  const schemaId = schema?.id ?? "";
  const grants = grantsKey(user.id, schemaId);
  const roles = rolesKey(user.id);
  const { change } = edits;
  const changeGrants = useCallback(
    (update: (current: Edits) => Edits) => {
      change(grants, update);
    },
    [change, grants],
  );
  const changeRoles = useCallback(
    (update: (current: Edits) => Edits) => {
      change(roles, update);
    },
    [change, roles],
  );
  const sections: Section<UserSection>[] = [
    { id: "permissions", label: "Permissions", count: null },
    { id: "memberOf", label: "Member Of", count: user.memberOf.length },
    { id: "settings", label: "Settings", count: null },
  ];

  const content = (): React.ReactNode => {
    switch (section) {
      case "permissions":
        return (
          schema && (
            <PermissionsPanel
              connectionId={connectionId}
              production={production}
              subject={grants}
              rows="places"
              reloads={reloads}
              load={() => loadUserAccess(connectionId, user.id, schema.id)}
              search={search}
              onSearchClear={() => {
                setSearch("");
              }}
              edits={edits.of(grants)}
              onEditsChange={changeGrants}
            />
          )
        );
      case "memberOf":
        return (
          <RolesSection
            connectionId={connectionId}
            production={production}
            user={user}
            users={users}
            edits={edits.of(roles)}
            onEditsChange={changeRoles}
            onRun={onRun}
          />
        );
      case "settings":
        return <UserSettingsSection user={user} />;
    }
  };

  return (
    <>
      <SectionTabs label={user.name} sections={sections} value={section} onValueChange={setSection}>
        {section === "permissions" && schema && (
          <>
            {schemas.length > 1 && (
              <OptionSelect
                label="Schema"
                icon={<FolderIcon className="text-muted-foreground" />}
                className="data-[size=sm]:h-7"
                options={schemas.map((node) => ({ label: node.label, value: node.id }))}
                value={schemaId}
                onValueChange={setPicked}
              />
            )}
            <SearchInput
              value={search}
              onValueChange={setSearch}
              placeholder="Search"
              label="Search tables and views"
              className="h-7 w-48 @max-2xl:w-28"
            />
          </>
        )}
      </SectionTabs>
      {content()}
    </>
  );
}
