import { CopyIcon, XIcon } from "lucide-react";
import { Shortcut } from "@/components/shortcut.tsx";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
} from "@/components/ui/context-menu.tsx";

export type WorkspaceTabMenuProps = {
  onClose: () => void;
  onCloseOthers: () => void;
  onCloseAll: () => void;
  onDuplicate: () => void;
};

export function WorkspaceTabMenu({
  onClose,
  onCloseOthers,
  onCloseAll,
  onDuplicate,
}: WorkspaceTabMenuProps): React.JSX.Element {
  return (
    <>
      <ContextMenuGroup>
        <ContextMenuItem onClick={onClose}>
          <XIcon />
          Close
          <ContextMenuShortcut>
            <Shortcut keys={["mod", "w"]} />
          </ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem onClick={onCloseOthers}>Close Others</ContextMenuItem>
        <ContextMenuItem onClick={onCloseAll}>Close All</ContextMenuItem>
      </ContextMenuGroup>
      <ContextMenuSeparator />
      <ContextMenuGroup>
        <ContextMenuItem onClick={onDuplicate}>
          <CopyIcon />
          Duplicate
        </ContextMenuItem>
      </ContextMenuGroup>
    </>
  );
}
