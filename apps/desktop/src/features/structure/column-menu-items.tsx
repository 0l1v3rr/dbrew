import { CopyIcon, Trash2Icon } from "lucide-react";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu.tsx";
import { copyText } from "@/lib/copy-text.ts";

export type ColumnMenuItemsProps = {
  name: string;
  canDrop: boolean;
  onDrop: () => void;
};

export function ColumnMenuItems({
  name,
  canDrop,
  onDrop,
}: ColumnMenuItemsProps): React.JSX.Element {
  return (
    <>
      <ContextMenuGroup>
        <ContextMenuItem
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
          Drop Column
        </ContextMenuItem>
      </ContextMenuGroup>
    </>
  );
}
