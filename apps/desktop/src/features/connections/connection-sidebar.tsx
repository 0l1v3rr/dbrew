import { FolderPlusIcon, PanelLeftCloseIcon, SettingsIcon } from "lucide-react";
import { useState } from "react";
import { BrandMark } from "@/components/brand-mark.tsx";
import { SearchInput } from "@/components/search-input.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { WindowHeader } from "@/components/window-header.tsx";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";
import { Button } from "@/components/ui/button.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { ConnectionTree } from "@/features/connections/connection-tree.tsx";
import { NewConnectionMenu } from "@/features/connections/new-connection-menu.tsx";
import type {
  Connection,
  NewConnectionRequest,
  TableSelection,
} from "@/features/connections/types.ts";
import type { ConnectionStore } from "@/features/connections/use-connection-store.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type ConnectionSidebarProps = {
  store: ConnectionStore;
  selection: TableSelection | null;
  onActivateConnection: (connection: Connection) => void;
  onOpenNode: (connection: Connection, node: TreeNode) => void;
  onOpenSettings: () => void;
  onOpenProjectSettings: (projectId: string) => void;
  onNewConnection: (request: NewConnectionRequest) => void;
  onEditConnection: (connection: Connection, projectId: string | null) => void;
  onCollapse: () => void;
};

export function ConnectionSidebar({
  store,
  selection,
  onActivateConnection,
  onOpenNode,
  onOpenSettings,
  onOpenProjectSettings,
  onNewConnection,
  onEditConnection,
  onCollapse,
}: ConnectionSidebarProps): React.JSX.Element {
  const [filter, setFilter] = useState("");

  return (
    <aside className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <WindowHeader windowControls>
        <span data-drag-through className="flex items-center gap-2">
          <BrandMark variant="glyph" className="size-5" />
          <span className="text-sm font-semibold tracking-tight">
            D<span className="text-brand">B</span>rew
          </span>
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
      </WindowHeader>
      <div className="flex shrink-0 items-center gap-0.5 px-2 pt-1 pb-3">
        <SearchInput
          value={filter}
          onValueChange={setFilter}
          placeholder="Name, host, project"
          label="Search connections by name, host or project"
        />
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                aria-label="New Project"
                className="text-muted-foreground"
                onClick={() => {
                  store
                    .addProject()
                    .then(onOpenProjectSettings)
                    .catch((error: unknown) => {
                      toast.add({
                        title: "Could not create the project",
                        description: errorMessage(error),
                        type: "error",
                      });
                    });
                }}
              />
            }
          >
            <FolderPlusIcon />
          </TooltipTrigger>
          <TooltipContent>New project</TooltipContent>
        </Tooltip>
        <NewConnectionMenu
          onSelect={(engine) => {
            onNewConnection(engine ? { engine } : {});
          }}
        />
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
            onNewConnection={onNewConnection}
            onEditConnection={onEditConnection}
          />
        </div>
      </ScrollArea>
      <footer className="flex h-11 shrink-0 items-center px-2">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Settings"
                className="text-muted-foreground"
                onClick={onOpenSettings}
              />
            }
          >
            <SettingsIcon />
          </TooltipTrigger>
          <TooltipContent>
            Settings <Shortcut keys={["mod", ","]} />
          </TooltipContent>
        </Tooltip>
      </footer>
    </aside>
  );
}
