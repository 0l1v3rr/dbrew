import {
  ArrowDownWideNarrowIcon,
  ArrowUpNarrowWideIcon,
  ClipboardListIcon,
  CopyIcon,
  EyeOffIcon,
  PinIcon,
  PinOffIcon,
  XIcon,
} from "lucide-react";
import { Shortcut } from "@/components/shortcut.tsx";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
} from "@/components/ui/context-menu.tsx";
import type { SortEntry } from "@/components/data-grid/types.ts";

export type HeaderMenuProps = {
  sorted: SortEntry["direction"] | undefined;
  pinned: boolean;
  onSort?: (direction: SortEntry["direction"] | null) => void;
  onCopyName: () => void;
  onCopyValues: () => void;
  onPin?: (pinned: boolean) => void;
  onHide?: () => void;
};

export function HeaderMenu({
  sorted,
  pinned,
  onSort,
  onCopyName,
  onCopyValues,
  onPin,
  onHide,
}: HeaderMenuProps): React.JSX.Element {
  return (
    <>
      {onSort && (
        <>
          <ContextMenuGroup>
            <ContextMenuItem
              disabled={sorted === "asc"}
              onClick={() => {
                onSort("asc");
              }}
            >
              <ArrowUpNarrowWideIcon />
              Sort Ascending
            </ContextMenuItem>
            <ContextMenuItem
              disabled={sorted === "desc"}
              onClick={() => {
                onSort("desc");
              }}
            >
              <ArrowDownWideNarrowIcon />
              Sort Descending
            </ContextMenuItem>
            {sorted && (
              <ContextMenuItem
                onClick={() => {
                  onSort(null);
                }}
              >
                <XIcon />
                Clear Sort
              </ContextMenuItem>
            )}
          </ContextMenuGroup>
          <ContextMenuSeparator />
        </>
      )}
      <ContextMenuGroup>
        <ContextMenuItem onClick={onCopyName}>
          <CopyIcon />
          Copy Column Name
        </ContextMenuItem>
        <ContextMenuItem onClick={onCopyValues}>
          <ClipboardListIcon />
          Copy Values
          <ContextMenuShortcut>
            <Shortcut keys={["mod", "c"]} />
          </ContextMenuShortcut>
        </ContextMenuItem>
      </ContextMenuGroup>
      {(onPin ?? onHide) && (
        <>
          <ContextMenuSeparator />
          <ContextMenuGroup>
            {onPin && (
              <ContextMenuItem
                onClick={() => {
                  onPin(!pinned);
                }}
              >
                {pinned ? <PinOffIcon /> : <PinIcon />}
                {pinned ? "Unpin Column" : "Pin Column"}
              </ContextMenuItem>
            )}
            {onHide && (
              <ContextMenuItem onClick={onHide}>
                <EyeOffIcon />
                Hide Column
              </ContextMenuItem>
            )}
          </ContextMenuGroup>
        </>
      )}
    </>
  );
}
