import {
  CopyIcon,
  EyeIcon,
  FileCodeIcon,
  FilterIcon,
  RefreshCwIcon,
  TableIcon,
  Trash2Icon,
} from "lucide-react";
import { Shortcut } from "@/components/shortcut.tsx";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
} from "@/components/ui/context-menu.tsx";
import { toast } from "@/components/ui/toast.tsx";

export type SchemaNodeMenuProps = {
  node: TreeNode;
  onOpen?: (node: TreeNode) => void;
};

function copy(text: string): void {
  void navigator.clipboard.writeText(text);
  toast.add({ title: `Copied ${text}`, type: "success" });
}

export function SchemaNodeMenu({ node, onOpen }: SchemaNodeMenuProps): React.JSX.Element {
  const isTable = node.icon === TableIcon;
  const isColumn = node.children === undefined && node.detail !== undefined;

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
        {isColumn && (
          <ContextMenuItem>
            <FilterIcon />
            Filter by {node.label}
          </ContextMenuItem>
        )}
        <ContextMenuItem
          onClick={() => {
            copy(node.label);
          }}
        >
          <CopyIcon />
          Copy Name
        </ContextMenuItem>
        {isTable && (
          <ContextMenuItem
            onClick={() => {
              copy(`SELECT * FROM ${node.id} LIMIT 100;`);
            }}
          >
            <CopyIcon />
            Copy SELECT
          </ContextMenuItem>
        )}
      </ContextMenuGroup>
      {!isColumn && (
        <>
          <ContextMenuSeparator />
          <ContextMenuGroup>
            <ContextMenuItem>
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
