import { FolderPlusIcon, PanelLeftCloseIcon, SearchIcon, SettingsIcon } from "lucide-react";
import { useState } from "react";
import { BrandMark } from "@/components/brand-mark.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";
import { Button } from "@/components/ui/button.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { ConnectionTree } from "@/features/connections/connection-tree.tsx";
import { NewConnectionMenu } from "@/features/connections/new-connection-menu.tsx";
import type { Connection, TableSelection } from "@/features/connections/types.ts";
import type { ConnectionStore } from "@/features/connections/use-connection-store.ts";

export type ConnectionSidebarProps = {
  store: ConnectionStore;
  selection: TableSelection | null;
  onActivateConnection: (connection: Connection) => void;
  onOpenNode: (connection: Connection, node: TreeNode) => void;
  onOpenSettings: () => void;
  onOpenProjectSettings: (projectId: string) => void;
  onCollapse: () => void;
};

export function ConnectionSidebar({
  store,
  selection,
  onActivateConnection,
  onOpenNode,
  onOpenSettings,
  onOpenProjectSettings,
  onCollapse,
}: ConnectionSidebarProps): React.JSX.Element {
  const [filter, setFilter] = useState("");

  return (
    <aside className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <header className="flex h-12 shrink-0 items-center gap-2 px-3">
        <BrandMark variant="glyph" className="size-5" />
        <span className="text-sm font-semibold tracking-tight">
          D<span className="text-brand">B</span>rew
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
      <div className="flex shrink-0 items-center gap-0.5 px-2 pb-2">
        <InputGroup className="h-8 border-transparent shadow-none hover:bg-sidebar-accent/60 has-[input:focus-visible]:bg-sidebar-accent/60 dark:bg-transparent dark:hover:bg-sidebar-accent/60">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            placeholder="Name, host, project"
            aria-label="Search connections by name, host or project"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
            }}
          />
        </InputGroup>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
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
        <NewConnectionMenu />
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-1 px-2 pb-2">
          <ConnectionTree
            store={store}
            filter={filter}
            selection={selection}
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
