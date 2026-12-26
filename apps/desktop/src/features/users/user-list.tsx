import { UserIcon, UsersIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { TableBody, TableCell, TableHead } from "@/components/ui/table.tsx";
import { MenuHead } from "@/features/structure/menu-head.tsx";
import { MenuRow } from "@/features/structure/menu-row.tsx";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { StructureLink } from "@/features/structure/structure-link.tsx";
import { StructureTable } from "@/features/structure/structure-table.tsx";
import type { DatabaseUser } from "@/features/users/api.ts";
import { userRights } from "@/features/users/user-facts.ts";
import { UserMenuItems } from "@/features/users/user-menu-items.tsx";

export type UserListProps = {
  users: readonly DatabaseUser[];
  /** The names of all roles, by id. */
  names: ReadonlyMap<string, string>;
  onOpen: (user: DatabaseUser) => void;
  onEdit: (user: DatabaseUser) => void;
  onDrop: (user: DatabaseUser) => void;
};

export function UserList({
  users,
  names,
  onOpen,
  onEdit,
  onDrop,
}: UserListProps): React.JSX.Element {
  // A column that would be empty from top to bottom is left out.
  const hosts = users.some((user) => user.host !== null);
  const roles = users.some((user) => user.memberOf.length > 0);
  const rights = users.some((user) => userRights(user).length > 0);
  const limits = users.some((user) => user.connectionLimit !== null);
  const expiry = users.some((user) => user.expires !== null);

  return (
    <StructureTable aria-label="Users">
      <StructureHeader>
        <MenuHead />
        <TableHead>Name</TableHead>
        {hosts && <TableHead>From Host</TableHead>}
        {roles && <TableHead>Member Of</TableHead>}
        {rights && <TableHead>Rights</TableHead>}
        {limits && <TableHead className="text-right">Connection Limit</TableHead>}
        {expiry && <TableHead>Password Expires</TableHead>}
      </StructureHeader>
      <TableBody>
        {users.map((user) => {
          const Icon = user.role ? UsersIcon : UserIcon;
          return (
            <MenuRow
              key={user.id}
              name={user.name}
              menu={
                <UserMenuItems
                  user={user}
                  onOpen={() => {
                    onOpen(user);
                  }}
                  onEdit={() => {
                    onEdit(user);
                  }}
                  onDrop={() => {
                    onDrop(user);
                  }}
                />
              }
            >
              <TableCell className="pr-6">
                <span className="flex items-center gap-2">
                  <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                  <StructureLink
                    onClick={() => {
                      onOpen(user);
                    }}
                  >
                    {user.name}
                  </StructureLink>
                  {user.role && (
                    <span className="font-sans text-xs text-muted-foreground">Role</span>
                  )}
                  {!user.role && !user.canLogIn && (
                    <span className="font-sans text-xs text-muted-foreground">Locked</span>
                  )}
                  {user.current && (
                    <Badge variant="outline" className="font-sans">
                      This Connection
                    </Badge>
                  )}
                </span>
              </TableCell>
              {hosts && <TableCell>{user.host}</TableCell>}
              {roles && (
                <TableCell>
                  {user.memberOf.map((role) => names.get(role) ?? role).join(", ")}
                </TableCell>
              )}
              {rights && <TableCell className="font-sans">{userRights(user).join(", ")}</TableCell>}
              {limits && (
                <TableCell className="text-right">
                  {user.connectionLimit?.toLocaleString("en-US")}
                </TableCell>
              )}
              {expiry && <TableCell>{user.expires}</TableCell>}
            </MenuRow>
          );
        })}
      </TableBody>
    </StructureTable>
  );
}
