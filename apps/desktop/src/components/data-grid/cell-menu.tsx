import {
  ArrowUpRightIcon,
  CircleSlashIcon,
  ClipboardPasteIcon,
  CopyIcon,
  FilterIcon,
} from "lucide-react";
import { Shortcut } from "@/components/shortcut.tsx";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
} from "@/components/ui/context-menu.tsx";

export type CellMenuProps = {
  editable: boolean;
  onCopy: () => void;
  onPaste: () => void;
  onSetNull: () => void;
  onFilter?: () => void;
  /** Left out where the cell points to no other row. */
  onOpenReference?: () => void;
};

export function CellMenu({
  editable,
  onCopy,
  onPaste,
  onSetNull,
  onFilter,
  onOpenReference,
}: CellMenuProps): React.JSX.Element {
  return (
    <>
      {onOpenReference && (
        <>
          <ContextMenuGroup>
            <ContextMenuItem onClick={onOpenReference}>
              <ArrowUpRightIcon />
              Open Referenced Row
            </ContextMenuItem>
          </ContextMenuGroup>
          <ContextMenuSeparator />
        </>
      )}
      <ContextMenuGroup>
        <ContextMenuItem onClick={onCopy}>
          <CopyIcon />
          Copy
          <ContextMenuShortcut>
            <Shortcut keys={["mod", "c"]} />
          </ContextMenuShortcut>
        </ContextMenuItem>
        {editable && (
          <ContextMenuItem onClick={onPaste}>
            <ClipboardPasteIcon />
            Paste
            <ContextMenuShortcut>
              <Shortcut keys={["mod", "v"]} />
            </ContextMenuShortcut>
          </ContextMenuItem>
        )}
      </ContextMenuGroup>
      {editable && (
        <>
          <ContextMenuSeparator />
          <ContextMenuGroup>
            <ContextMenuItem onClick={onSetNull}>
              <CircleSlashIcon />
              Set NULL
              <ContextMenuShortcut>
                <Shortcut keys={["Del"]} />
              </ContextMenuShortcut>
            </ContextMenuItem>
          </ContextMenuGroup>
        </>
      )}
      {onFilter && (
        <>
          <ContextMenuSeparator />
          <ContextMenuGroup>
            <ContextMenuItem onClick={onFilter}>
              <FilterIcon />
              Filter by This Value
            </ContextMenuItem>
          </ContextMenuGroup>
        </>
      )}
    </>
  );
}
