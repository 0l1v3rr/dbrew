import { CopyIcon, EyeIcon } from "lucide-react";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
} from "@/components/ui/context-menu.tsx";
import type { KeyNode } from "@/features/keys/key-model.ts";
import { copyText } from "@/lib/copy-text.ts";

export type KeyNodeMenuProps = {
  node: KeyNode;
  onOpen: (name: string) => void;
};

export function KeyNodeMenu({ node, onOpen }: KeyNodeMenuProps): React.JSX.Element {
  const { key, prefix } = node;

  return (
    <ContextMenuGroup>
      <ContextMenuLabel className="max-w-80 truncate font-mono text-xs">{prefix}</ContextMenuLabel>
      {key && (
        <ContextMenuItem
          onClick={() => {
            onOpen(key.name);
          }}
        >
          <EyeIcon />
          Open
        </ContextMenuItem>
      )}
      <ContextMenuItem
        onClick={() => {
          void copyText(prefix);
        }}
      >
        <CopyIcon />
        {key ? "Copy Name" : "Copy Prefix"}
      </ContextMenuItem>
    </ContextMenuGroup>
  );
}
