import {
  CopyIcon,
  EyeIcon,
  FileCodeIcon,
  FilterIcon,
  RefreshCwIcon,
  Trash2Icon,
} from "lucide-react";
import { Shortcut } from "@/components/shortcut.tsx";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
} from "@/components/ui/context-menu.tsx";
import type { SchemaNode } from "@/features/connections/types.ts";
import { copyText } from "@/lib/copy-text.ts";

export type SchemaNodeMenuProps = {
  node: SchemaNode;
  onOpen?: (node: SchemaNode) => void;
  onRefresh?: () => void;
};

export function SchemaNodeMenu({
  node,
  onOpen,
  onRefresh,
}: SchemaNodeMenuProps): React.JSX.Element {
  const isTable = node.kind === "table";
  const refreshable = isTable || node.kind === "folder";

  return (
    <>
      <ContextMenuGroup>
        <ContextMenuLabel className="font-mono text-xs">{node.id}</ContextMenuLabel>
        {isTable && (
          <>
            <ContextMenuItem onClick={() => onOpen?.(node)}>
              <EyeIcon />
              Open
              <ContextMenuShortcut>
                <Shortcut keys={["enter"]} />
              </ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem>
              <FileCodeIcon />
              Query in New Tab
            </ContextMenuItem>
          </>
        )}
        {node.kind === "column" && (
          <ContextMenuItem>
            <FilterIcon />
            Filter by {node.label}
          </ContextMenuItem>
        )}
        <ContextMenuItem
          onClick={() => {
            void copyText(node.label);
          }}
        >
          <CopyIcon />
          Copy Name
        </ContextMenuItem>
      </ContextMenuGroup>
      {refreshable && (
        <>
          <ContextMenuSeparator />
          <ContextMenuGroup>
            <ContextMenuItem onClick={onRefresh}>
              <RefreshCwIcon />
              Refresh
            </ContextMenuItem>
            {isTable && (
              <ContextMenuItem variant="destructive">
                <Trash2Icon />
                Drop Table
              </ContextMenuItem>
            )}
          </ContextMenuGroup>
        </>
      )}
    </>
  );
}
