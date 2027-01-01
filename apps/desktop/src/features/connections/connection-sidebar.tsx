import { FolderPlusIcon, PanelLeftCloseIcon, SettingsIcon } from "lucide-react";
import { useState } from "react";
import { BrandMark } from "@/components/brand-mark.tsx";
import { PlugPlusIcon } from "@/components/plug-plus-icon.tsx";
import { SearchInput } from "@/components/search-input.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { WindowHeader } from "@/components/window-header.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { ConnectionTree } from "@/features/connections/connection-tree.tsx";
import { NewConnectionMenu } from "@/features/connections/new-connection-menu.tsx";
import type {
  Connection,
  NewConnectionRequest,
  SchemaNode,
  TableSelection,
} from "@/features/connections/types.ts";
import type { ConnectionStore } from "@/features/connections/use-connection-store.ts";
import { canUpdate } from "@/features/updates/api.ts";
import { SidebarUpdateButton } from "@/features/updates/sidebar-update-button.tsx";
import { errorMessage } from "@/lib/error-message.ts";

export type ConnectionSidebarProps = {
  store: ConnectionStore;
  selection: TableSelection | null;
  onActivateConnection: (connection: Connection) => void;
  onOpenNode: (connection: Connection, node: SchemaNode) => void;
  onNewQuery: (connection: Connection, node?: SchemaNode) => void;
  onViewDiagram: (connection: Connection) => void;
  onViewStructure: (connection: Connection, node?: SchemaNode) => void;
  onViewUsers: (connection: Connection) => void;
  onViewKeys: (connection: Connection) => void;
  onCreateDatabase: (connection: Connection) => void;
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
  onNewQuery,
  onViewDiagram,
  onViewStructure,
  onViewUsers,
  onViewKeys,
  onCreateDatabase,
  onOpenSettings,
  onOpenProjectSettings,
  onNewConnection,
  onEditConnection,
  onCollapse,
}: ConnectionSidebarProps): React.JSX.Element {
  const [filter, setFilter] = useState("");

  const addProject = (): void => {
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
  };

  return (
    <aside className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <WindowHeader windowControls>
        <span data-drag-through className="flex items-center gap-2">
          <BrandMark variant="glyph" className="size-5" />
          <span className="text-sm font-semibold tracking-tight">
            D<span className="text-brand">B</span>rew
          </span>
        </span>
        <TooltipIconButton
          label="Collapse Sidebar"
          shortcut={["mod", "b"]}
          className="ml-auto text-muted-foreground"
          onClick={onCollapse}
        >
          <PanelLeftCloseIcon />
        </TooltipIconButton>
      </WindowHeader>
      <div className="flex shrink-0 items-center gap-0.5 px-2 pt-1 pb-3">
        <SearchInput
          value={filter}
          onValueChange={setFilter}
          placeholder="Search"
          label="Search connections and tables"
        />
        <TooltipIconButton
          label="New Project"
          size="icon"
          className="text-muted-foreground"
          onClick={addProject}
        >
          <FolderPlusIcon />
        </TooltipIconButton>
        <NewConnectionMenu
          onSelect={(engine) => {
            onNewConnection(engine ? { engine } : {});
          }}
        />
      </div>
      <ContextMenu>
        <ContextMenuTrigger
          render={<ScrollArea className="min-h-0 flex-1" />}
          onContextMenu={(event) => {
            // The dialogs of the tree are its children in React, but not on the page.
            if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) {
              event.preventBaseUIHandler();
            }
          }}
        >
          <div className="flex flex-col gap-1 px-2 pb-2">
            <ConnectionTree
              store={store}
              filter={filter}
              selection={selection}
              onActivateConnection={onActivateConnection}
              onOpenNode={onOpenNode}
              onNewQuery={onNewQuery}
              onViewDiagram={onViewDiagram}
              onViewStructure={onViewStructure}
              onViewUsers={onViewUsers}
              onViewKeys={onViewKeys}
              onCreateDatabase={onCreateDatabase}
              onOpenProjectSettings={onOpenProjectSettings}
              onNewConnection={onNewConnection}
              onEditConnection={onEditConnection}
            />
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="min-w-48">
          <ContextMenuGroup>
            <ContextMenuItem onClick={addProject}>
              <FolderPlusIcon />
              New Project
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => {
                onNewConnection({});
              }}
            >
              <PlugPlusIcon />
              New Connection
            </ContextMenuItem>
          </ContextMenuGroup>
        </ContextMenuContent>
      </ContextMenu>
      <footer className="flex h-11 shrink-0 items-center justify-between px-2">
        <TooltipIconButton
          label="Settings"
          shortcut={["mod", ","]}
          className="text-muted-foreground"
          onClick={onOpenSettings}
        >
          <SettingsIcon />
        </TooltipIconButton>
        {canUpdate() && <SidebarUpdateButton />}
      </footer>
    </aside>
  );
}
