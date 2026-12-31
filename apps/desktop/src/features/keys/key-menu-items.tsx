import { CopyIcon, EyeIcon, PencilIcon, TimerIcon, Trash2Icon } from "lucide-react";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
} from "@/components/ui/context-menu.tsx";
import type { KeyRequest } from "@/features/keys/key-dialog.tsx";
import { copyText } from "@/lib/copy-text.ts";

export type KeyMenuItemsProps = {
  name: string;
  /** Left out where the key is open already. */
  onOpen?: () => void;
  onRequest: (request: KeyRequest) => void;
};

/** What can be done with a key, for its row in the tree and its page. */
export function KeyMenuItems({ name, onOpen, onRequest }: KeyMenuItemsProps): React.JSX.Element {
  return (
    <>
      <ContextMenuGroup>
        <ContextMenuLabel className="max-w-80 truncate font-mono text-xs">{name}</ContextMenuLabel>
        {onOpen && (
          <ContextMenuItem onClick={onOpen}>
            <EyeIcon />
            Open
          </ContextMenuItem>
        )}
        <ContextMenuItem
          onClick={() => {
            void copyText(name);
          }}
        >
          <CopyIcon />
          Copy Name
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            onRequest({ kind: "rename", name });
          }}
        >
          <PencilIcon />
          Rename
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            onRequest({ kind: "expire", name });
          }}
        >
          <TimerIcon />
          Set Expiry
        </ContextMenuItem>
      </ContextMenuGroup>
      <ContextMenuSeparator />
      <ContextMenuGroup>
        <ContextMenuItem
          variant="destructive"
          onClick={() => {
            onRequest({ kind: "delete", name });
          }}
        >
          <Trash2Icon />
          Delete Key
        </ContextMenuItem>
      </ContextMenuGroup>
    </>
  );
}
