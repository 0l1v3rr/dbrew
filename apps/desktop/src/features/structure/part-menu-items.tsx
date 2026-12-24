import { CopyIcon, PencilIcon, Trash2Icon } from "lucide-react";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu.tsx";
import { copyText } from "@/lib/copy-text.ts";

export type PartMenuItemsProps = {
  name: string;
  /** What the part is, in Title Case: "Column", "Index". */
  noun: string;
  canEdit: boolean;
  canDrop: boolean;
  onEdit?: () => void;
  onDrop: () => void;
};

/** The menu of a part of a table: a column, an index or a foreign key. */
export function PartMenuItems({
  name,
  noun,
  canEdit,
  canDrop,
  onEdit,
  onDrop,
}: PartMenuItemsProps): React.JSX.Element {
  return (
    <>
      <ContextMenuGroup>
        {onEdit && (
          <ContextMenuItem disabled={!canEdit} onClick={onEdit}>
            <PencilIcon />
            Edit {noun}
          </ContextMenuItem>
        )}
        <ContextMenuItem
          disabled={name === ""}
          onClick={() => {
            void copyText(name);
          }}
        >
          <CopyIcon />
          Copy Name
        </ContextMenuItem>
      </ContextMenuGroup>
      <ContextMenuSeparator />
      <ContextMenuGroup>
        <ContextMenuItem variant="destructive" disabled={!canDrop} onClick={onDrop}>
          <Trash2Icon />
          Drop {noun}
        </ContextMenuItem>
      </ContextMenuGroup>
    </>
  );
}
