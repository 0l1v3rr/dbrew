import { CopyIcon, ListChecksIcon, PencilIcon, Trash2Icon } from "lucide-react";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu.tsx";
import type { DatabaseUser } from "@/features/users/api.ts";
import { copyText } from "@/lib/copy-text.ts";

export type UserMenuItemsProps = {
  user: DatabaseUser;
  onOpen: () => void;
  onEdit: () => void;
  onDrop: () => void;
};

export function UserMenuItems({
  user,
  onOpen,
  onEdit,
  onDrop,
}: UserMenuItemsProps): React.JSX.Element {
  return (
    <>
      <ContextMenuGroup>
        <ContextMenuItem onClick={onOpen}>
          <ListChecksIcon />
          Permissions
        </ContextMenuItem>
        <ContextMenuItem disabled={!user.canEdit} onClick={onEdit}>
          <PencilIcon />
          Edit
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            void copyText(user.name);
          }}
        >
          <CopyIcon />
          Copy Name
        </ContextMenuItem>
      </ContextMenuGroup>
      <ContextMenuSeparator />
      <ContextMenuGroup>
        <ContextMenuItem variant="destructive" disabled={!user.canDrop} onClick={onDrop}>
          <Trash2Icon />
          Drop {user.role ? "Role" : "User"}
        </ContextMenuItem>
      </ContextMenuGroup>
    </>
  );
}
