import { PanelLeftOpenIcon, TableIcon } from "lucide-react";
import { lazy, Suspense } from "react";
import { HomePage } from "@/app/home-page.tsx";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { WindowHeader } from "@/components/window-header.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { WorkspaceTabs } from "@/components/workspace-tabs/workspace-tabs.tsx";
import { ProjectIcon } from "@/features/connections/project-icon.tsx";
import { type Connection, connectionName, type Project } from "@/features/connections/types.ts";
import { cn } from "@/lib/utils.ts";

const TableView = lazy(async () => ({
  default: (await import("@/app/table-view.tsx")).TableView,
}));

export type TableTab = {
  id: string;
  title: string;
  connectionId: string;
  nodeId: string;
};

export type MainPanelProps = {
  tabs: TableTab[];
  activeTabId: string | null;
  connection: Connection | undefined;
  project: Project | undefined;
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  onActivateTab: (id: string) => void;
  onCloseTab: (id: string) => void;
};

export function MainPanel({
  tabs,
  activeTabId,
  connection,
  project,
  sidebarCollapsed,
  onExpandSidebar,
  onActivateTab,
  onCloseTab,
}: MainPanelProps): React.JSX.Element {
  const activeIndex = tabs.findIndex((tab) => tab.id === activeTabId);
  const production = connection?.environment?.kind === "production";

  return (
    <main className="flex h-full min-w-0 flex-col bg-background">
      <WindowHeader windowControls={sidebarCollapsed} className="border-b">
        {sidebarCollapsed && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Expand Sidebar"
                  className="text-muted-foreground"
                  onClick={onExpandSidebar}
                />
              }
            >
              <PanelLeftOpenIcon />
            </TooltipTrigger>
            <TooltipContent>
              Toggle sidebar <Shortcut keys={["mod", "b"]} />
            </TooltipContent>
          </Tooltip>
        )}
        {connection && (
          <div data-drag-through className="flex min-w-0 items-center gap-2 text-sm">
            {project && (
              <>
                <ProjectIcon project={project} />
                <span className="truncate text-muted-foreground">{project.name}</span>
                <span className="text-muted-foreground">/</span>
              </>
            )}
            <EngineIcon engine={connection.engine} size="sm" />
            <span className="truncate font-medium">{connectionName(connection)}</span>
            {connection.environment && (
              <EnvironmentBadge
                kind={connection.environment.kind}
                label={connection.environment.label}
              />
            )}
            <span className="hidden truncate font-mono text-xs text-muted-foreground lg:inline">
              {connection.host}
            </span>
          </div>
        )}
      </WindowHeader>
      {production && (
        <div className="flex h-7 shrink-0 items-center justify-center bg-destructive/10 px-2 text-xs font-medium text-destructive">
          <span className="truncate">Production: changes affect real data</span>
        </div>
      )}
      {tabs.length > 0 && (
        <WorkspaceTabs
          tabs={tabs.map((tab) => ({ id: tab.id, title: tab.title, icon: TableIcon }))}
          activeId={activeTabId}
          onActivate={onActivateTab}
          onClose={onCloseTab}
        />
      )}
      <div className={cn("min-h-0 flex-1", activeIndex === -1 && "overflow-auto")}>
        {activeIndex === -1 ? (
          <HomePage />
        ) : (
          <Suspense>
            <TableView key={activeTabId} seed={activeIndex + 1} />
          </Suspense>
        )}
      </div>
    </main>
  );
}
