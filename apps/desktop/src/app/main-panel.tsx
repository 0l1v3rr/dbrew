import { FileCodeIcon, PanelLeftOpenIcon, TableIcon, WorkflowIcon } from "lucide-react";
import { lazy, Suspense } from "react";
import { HomePage } from "@/app/home-page.tsx";
import type { SavedTab } from "@/features/settings/api.ts";
import { ConnectionSummary } from "@/components/connection-summary.tsx";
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
import type { DiagramLayout } from "@/features/diagram/diagram-model.ts";
import { cn } from "@/lib/utils.ts";

const TableView = lazy(async () => ({
  default: (await import("@/features/table/table-view.tsx")).TableView,
}));

const QueryView = lazy(async () => ({
  default: (await import("@/features/query/query-view.tsx")).QueryView,
}));

const DiagramView = lazy(async () => ({
  default: (await import("@/features/diagram/diagram-view.tsx")).DiagramView,
}));

const tabIcons = { table: TableIcon, query: FileCodeIcon, diagram: WorkflowIcon };

export type MainPanelProps = {
  tabs: TabsState<SavedTab>;
  connection: Connection | undefined;
  connections: ReadonlyMap<string, Connection>;
  project: Project | undefined;
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  onTabsChange: (tabs: TabsState<SavedTab>) => void;
  onNewQuery?: () => void;
  onQueryChange: (tabId: string, sql: string) => void;
  onDiagramChange: (tabId: string, layout: DiagramLayout) => void;
  onOpenTable: (connectionId: string, table: { id: string; label: string }) => void;
  onOpenQuery: (connectionId: string, tableId: string) => void;
  onConnect: (connectionId: string) => void;
  onRefreshConnection: (connectionId: string) => void;
};

export function MainPanel({
  tabs,
  connection,
  connections,
  project,
  sidebarCollapsed,
  onExpandSidebar,
  onTabsChange,
  onNewQuery,
  onQueryChange,
  onDiagramChange,
  onOpenTable,
  onOpenQuery,
  onConnect,
  onRefreshConnection,
}: MainPanelProps): React.JSX.Element {
  const activeIndex = tabs.tabs.findIndex((tab) => tab.id === tabs.activeId);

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
      {tabs.tabs.length > 0 && (
        <WorkspaceTabs
          tabs={tabs.tabs.map((tab) => ({
            id: tab.id,
            title: tab.title,
            icon: tabIcons[tab.kind],
          }))}
          activeId={tabs.activeId}
          onActivate={(id) => {
            onTabsChange({ ...tabs, activeId: id });
          }}
          onClose={(id) => {
            onTabsChange(closeTabs(tabs, (tab) => tab.id !== id));
          }}
          onNew={onNewQuery}
          contextMenu={(data) => {
            const tab = tabs.tabs.find((entry) => entry.id === data.id);
            return tab && <WorkspaceTabMenu tab={tab} state={tabs} onChange={onTabsChange} />;
          }}
        />
      )}
      <div className={cn("min-h-0 flex-1", activeIndex === -1 && "overflow-auto")}>
        {activeIndex === -1 && <HomePage />}
        {tabs.tabs.map((tab) => {
          const tabConnection = connections.get(tab.connectionId);
          return (
            tabConnection && (
              <div key={tab.id} className={cn("h-full", tab.id !== tabs.activeId && "hidden")}>
                <Suspense>
                  {tab.kind === "query" ? (
                    <QueryView
                      connection={tabConnection}
                      table={tab.nodeId}
                      sql={tab.sql}
                      onSqlChange={(sql) => {
                        onQueryChange(tab.id, sql);
                      }}
                      onConnect={() => {
                        onConnect(tab.connectionId);
                      }}
                      onRefreshConnection={() => {
                        onRefreshConnection(tab.connectionId);
                      }}
                    />
                  ) : tab.kind === "diagram" ? (
                    <DiagramView
                      connection={tabConnection}
                      layout={tab}
                      onLayoutChange={(layout) => {
                        onDiagramChange(tab.id, layout);
                      }}
                      onOpenTable={(table) => {
                        onOpenTable(tab.connectionId, { id: table.id, label: table.name });
                      }}
                      onNewQuery={(table) => {
                        onOpenQuery(tab.connectionId, table.id);
                      }}
                      onConnect={() => {
                        onConnect(tab.connectionId);
                      }}
                    />
                  ) : (
                    <TableView
                      connection={tabConnection}
                      table={tab.nodeId}
                      title={tab.title}
                      active={tab.id === tabs.activeId}
                      onConnect={() => {
                        onConnect(tab.connectionId);
                      }}
                      onRefreshConnection={() => {
                        onRefreshConnection(tab.connectionId);
                      }}
                    />
                  )}
                </Suspense>
              </div>
            )
          );
        })}
      </div>
    </main>
  );
}
