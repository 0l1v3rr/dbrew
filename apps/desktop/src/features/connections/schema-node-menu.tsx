import {
  CodeIcon,
  CopyIcon,
  EyeIcon,
  FileCodeIcon,
  NetworkIcon,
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
  onNewQuery?: (node: SchemaNode) => void;
  onViewStructure?: (node: SchemaNode) => void;
  onRefresh?: () => void;
};

export function SchemaNodeMenu({
  node,
  onOpen,
  onNewQuery,
  onViewStructure,
  onRefresh,
}: SchemaNodeMenuProps): React.JSX.Element {
  const isTable = node.kind === "table";
  const hasRows = isTable || node.kind === "view";
  const isSchema = node.kind === "schema";
  const hasKeys = node.kind === "keys";
  const refreshable = isTable || isSchema || hasKeys || node.kind === "folder";

  return (
    <>
      <ContextMenuGroup>
        <ContextMenuLabel className="font-mono text-xs">{node.id}</ContextMenuLabel>
        {(hasRows || hasKeys) && (
          <ContextMenuItem onClick={() => onOpen?.(node)}>
            <EyeIcon />
            Open
            <ContextMenuShortcut>
              <Shortcut keys={["enter"]} />
            </ContextMenuShortcut>
          </ContextMenuItem>
        )}
        {hasRows && (
          <ContextMenuItem onClick={() => onNewQuery?.(node)}>
            <FileCodeIcon />
            New Query
          </ContextMenuItem>
        )}
        {(hasRows || isSchema) && (
          <ContextMenuItem onClick={() => onViewStructure?.(node)}>
            <NetworkIcon />
            Structure
          </ContextMenuItem>
        )}
        {node.kind === "function" && (
          <ContextMenuItem onClick={() => onViewStructure?.(node)}>
            <CodeIcon />
            Show Source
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
