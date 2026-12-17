import { CopyIcon, CopyPlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { Shortcut } from "@/components/shortcut.tsx";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
} from "@/components/ui/context-menu.tsx";

export type RowMenuProps = {
  count: number;
  onCopy: () => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  onRestore?: () => void;
};

export function RowMenu({
  count,
  onCopy,
  onDuplicate,
  onDelete,
  onRestore,
}: RowMenuProps): React.JSX.Element {
  const rows = count === 1 ? "Row" : `${count.toLocaleString()} Rows`;

  return (
    <>
      <ContextMenuGroup>
        <ContextMenuItem onClick={onCopy}>
          <CopyIcon />
          Copy {rows}
          <ContextMenuShortcut>
            <Shortcut keys={["mod", "c"]} />
          </ContextMenuShortcut>
        </ContextMenuItem>
        {onDuplicate && (
          <ContextMenuItem onClick={onDuplicate}>
            <CopyPlusIcon />
            Duplicate {rows}
          </ContextMenuItem>
        )}
      </ContextMenuGroup>
      {(onRestore ?? onDelete) && (
        <>
          <ContextMenuSeparator />
          <ContextMenuGroup>
            {onRestore ? (
              <ContextMenuItem onClick={onRestore}>
                <RotateCcwIcon />
                Restore {rows}
              </ContextMenuItem>
            ) : (
              <ContextMenuItem variant="destructive" onClick={onDelete}>
                <Trash2Icon />
                Delete {rows}
                <ContextMenuShortcut>
                  <Shortcut keys={["Del"]} />
                </ContextMenuShortcut>
              </ContextMenuItem>
            )}
          </ContextMenuGroup>
        </>
      )}
    </>
  );
}
