import { FoldVerticalIcon, SettingsIcon, Trash2Icon } from "lucide-react";
import { PlugPlusIcon } from "@/components/plug-plus-icon.tsx";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu.tsx";

export type ProjectMenuItemsProps = {
  onNewConnection: () => void;
  onOpenSettings: () => void;
  onCollapseOthers: () => void;
  onDelete: () => void;
};

export function ProjectMenuItems({
  onNewConnection,
  onOpenSettings,
  onCollapseOthers,
  onDelete,
}: ProjectMenuItemsProps): React.JSX.Element {
  return (
    <>
      <DropdownMenuGroup>
        <DropdownMenuItem onClick={onNewConnection}>
          <PlugPlusIcon />
          New Connection
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCollapseOthers}>
          <FoldVerticalIcon />
          Collapse Others
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onOpenSettings}>
          <SettingsIcon />
          Project Settings
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2Icon />
          Delete Project
        </DropdownMenuItem>
      </DropdownMenuGroup>
    </>
  );
}
