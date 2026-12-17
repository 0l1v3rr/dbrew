import { PanelLeftOpenIcon, TableIcon } from "lucide-react";
import { lazy, Suspense } from "react";
import { HomePage } from "@/app/home-page.tsx";
import { ConnectionSummary } from "@/components/connection-summary.tsx";
import { ProductionBanner } from "@/components/production-banner.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { WindowHeader } from "@/components/window-header.tsx";
import { closeTabs, type TabsState } from "@/components/workspace-tabs/tab-actions.ts";
import { WorkspaceTabMenu } from "@/components/workspace-tabs/workspace-tab-menu.tsx";
import { WorkspaceTabs } from "@/components/workspace-tabs/workspace-tabs.tsx";
import { ProjectIcon } from "@/features/connections/project-icon.tsx";
import {
  type Connection,
  connectionName,
  type Project,
  statusDot,
} from "@/features/connections/types.ts";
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
  tabs: TabsState<TableTab>;
  connection: Connection | undefined;
  project: Project | undefined;
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  onTabsChange: (tabs: TabsState<TableTab>) => void;
};

export function MainPanel({
  tabs,
  connection,
  project,
  sidebarCollapsed,
  onExpandSidebar,
  onTabsChange,
}: MainPanelProps): React.JSX.Element {
  const activeIndex = tabs.tabs.findIndex((tab) => tab.id === tabs.activeId);
  const production = connection?.environment === "production";

  return (
    <main className="flex h-full min-w-0 flex-col bg-background">
      <WindowHeader windowControls={sidebarCollapsed} className="border-b">
        {sidebarCollapsed && (
          <TooltipIconButton
            label="Expand Sidebar"
            shortcut={["mod", "b"]}
            className="text-muted-foreground"
            onClick={onExpandSidebar}
          >
            <PanelLeftOpenIcon />
          </TooltipIconButton>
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
            <ConnectionSummary
              engine={connection.engine}
              name={connectionName(connection)}
              host={connection.host}
              environment={connection.environment}
              status={statusDot(connection.status)}
              className="flex-none"
            />
          </div>
        )}
      </WindowHeader>
      {production && <ProductionBanner />}
      {tabs.tabs.length > 0 && (
        <WorkspaceTabs
          tabs={tabs.tabs.map((tab) => ({ id: tab.id, title: tab.title, icon: TableIcon }))}
          activeId={tabs.activeId}
          onActivate={(id) => {
            onTabsChange({ ...tabs, activeId: id });
          }}
          onClose={(id) => {
            onTabsChange(closeTabs(tabs, (tab) => tab.id !== id));
          }}
          contextMenu={(data) => {
            const tab = tabs.tabs.find((entry) => entry.id === data.id);
            return tab && <WorkspaceTabMenu tab={tab} state={tabs} onChange={onTabsChange} />;
          }}
        />
      )}
      <div className={cn("min-h-0 flex-1", activeIndex === -1 && "overflow-auto")}>
        {activeIndex === -1 ? (
          <HomePage />
        ) : (
          <Suspense>
            <TableView key={tabs.activeId} seed={activeIndex + 1} />
          </Suspense>
        )}
      </div>
    </main>
  );
}
