import glyphLight from "@repo/assets/brand/glyph-on-light.svg";
import glyphDark from "@repo/assets/brand/glyph.svg";
import { FolderPlusIcon, PanelLeftCloseIcon, SearchIcon, SettingsIcon } from "lucide-react";
import { useState } from "react";
import { Shortcut } from "@/components/shortcut.tsx";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";
import { Button } from "@/components/ui/button.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { ConnectionTree } from "@/features/connections/connection-tree.tsx";
import type { Connection } from "@/features/connections/types.ts";
import type { ConnectionStore } from "@/features/connections/use-connection-store.ts";
import { useDarkMode } from "@/hooks/use-dark-mode.ts";

export type ConnectionSidebarProps = {
  store: ConnectionStore;
  activeConnectionId: string | null;
  onActivateConnection: (connection: Connection) => void;
  onOpenNode: (connection: Connection, node: TreeNode) => void;
  onOpenSettings: () => void;
  onOpenProjectSettings: (projectId: string) => void;
  onCollapse: () => void;
};

export function ConnectionSidebar({
  store,
  activeConnectionId,
  onActivateConnection,
  onOpenNode,
  onOpenSettings,
  onOpenProjectSettings,
  onCollapse,
}: ConnectionSidebarProps): React.JSX.Element {
  const [filter, setFilter] = useState("");
  const dark = useDarkMode();

  return (
    <aside className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <header className="flex h-12 shrink-0 items-center gap-2 px-3">
        <img src={dark ? glyphDark : glyphLight} alt="" className="size-5" />
        <span className="text-sm font-semibold tracking-tight">
          D<span className="text-primary">B</span>rew
        </span>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Collapse Sidebar"
                className="ml-auto text-muted-foreground"
                onClick={onCollapse}
              />
            }
          >
            <PanelLeftCloseIcon />
          </TooltipTrigger>
          <TooltipContent>
            Toggle sidebar <Shortcut keys={["mod", "b"]} />
          </TooltipContent>
        </Tooltip>
      </header>
      <div className="flex shrink-0 items-center gap-1 px-3 pb-2">
        <InputGroup className="h-8">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            placeholder="Search"
            aria-label="Search connections"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
            }}
          />
        </InputGroup>
      </div>
      <div className="flex h-7 shrink-0 items-center justify-between pr-2 pl-4">
        <span className="text-xs font-medium text-muted-foreground">Connections</span>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="New Project"
                className="text-muted-foreground"
                onClick={() => {
                  onOpenProjectSettings(store.addProject());
                }}
              />
            }
          >
            <FolderPlusIcon />
          </TooltipTrigger>
          <TooltipContent>New project</TooltipContent>
        </Tooltip>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-1 px-2 pb-2">
          <ConnectionTree
            store={store}
            filter={filter}
            activeConnectionId={activeConnectionId}
            onActivateConnection={onActivateConnection}
            onOpenNode={onOpenNode}
            onOpenProjectSettings={onOpenProjectSettings}
          />
        </div>
      </ScrollArea>
      <footer className="flex h-11 shrink-0 items-center border-t border-sidebar-border px-2">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={onOpenSettings}
              />
            }
          >
            <SettingsIcon data-icon="inline-start" />
            Settings
          </TooltipTrigger>
          <TooltipContent>
            Settings <Shortcut keys={["mod", ","]} />
          </TooltipContent>
        </Tooltip>
      </footer>
    </aside>
  );
}
