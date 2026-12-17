import { CopyIcon, CopyXIcon, ListXIcon, XIcon } from "lucide-react";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu.tsx";
import {
  closeTabs,
  duplicateTab,
  type TabsState,
} from "@/components/workspace-tabs/tab-actions.ts";

export type WorkspaceTabMenuProps<T extends { id: string; title: string }> = {
  tab: T;
  state: TabsState<T>;
  onChange: (state: TabsState<T>) => void;
};

export function WorkspaceTabMenu<T extends { id: string; title: string }>({
  tab,
  state,
  onChange,
}: WorkspaceTabMenuProps<T>): React.JSX.Element {
  return (
    <>
      <ContextMenuGroup>
        <ContextMenuItem
          onClick={() => {
            onChange(closeTabs(state, (other) => other.id !== tab.id));
          }}
        >
          <XIcon />
          Close
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            onChange(closeTabs(state, (other) => other.id === tab.id));
          }}
        >
          <CopyXIcon />
          Close Others
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            onChange(closeTabs(state, () => false));
          }}
        >
          <ListXIcon />
          Close All
        </ContextMenuItem>
      </ContextMenuGroup>
      <ContextMenuSeparator />
      <ContextMenuGroup>
        <ContextMenuItem
          onClick={() => {
            onChange(duplicateTab(state, tab, `${tab.id}-${String(Date.now())}`));
          }}
        >
          <CopyIcon />
          Duplicate
        </ContextMenuItem>
      </ContextMenuGroup>
    </>
  );
}
