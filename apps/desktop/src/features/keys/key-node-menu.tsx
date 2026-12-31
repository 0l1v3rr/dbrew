import { CopyIcon } from "lucide-react";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
} from "@/components/ui/context-menu.tsx";
import type { KeyRequest } from "@/features/keys/key-dialog.tsx";
import { KeyMenuItems } from "@/features/keys/key-menu-items.tsx";
import type { KeyNode } from "@/features/keys/key-model.ts";
import { copyText } from "@/lib/copy-text.ts";

export type KeyNodeMenuProps = {
  node: KeyNode;
  onOpen: (name: string) => void;
  onRequest: (request: KeyRequest) => void;
};

export function KeyNodeMenu({ node, onOpen, onRequest }: KeyNodeMenuProps): React.JSX.Element {
  const { key, prefix } = node;
  if (key) {
    return (
      <KeyMenuItems
        name={key.name}
        onOpen={() => {
          onOpen(key.name);
        }}
        onRequest={onRequest}
      />
    );
  }
  return (
    <ContextMenuGroup>
      <ContextMenuLabel className="max-w-80 truncate font-mono text-xs">{prefix}</ContextMenuLabel>
      <ContextMenuItem
        onClick={() => {
          void copyText(prefix);
        }}
      >
        <CopyIcon />
        Copy Prefix
      </ContextMenuItem>
    </ContextMenuGroup>
  );
}
