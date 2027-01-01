import { PanelLeftOpenIcon } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { HomePage } from "@/app/home-page.tsx";
import { tabIcons } from "@/app/tab-icons.ts";
import type { SavedTab } from "@/features/settings/api.ts";
import { ConnectionSummary } from "@/components/connection-summary.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { WindowHeader } from "@/components/window-header.tsx";
import {
  closeTabs,
  discardedChanges,
  type TabsState,
} from "@/components/workspace-tabs/tab-actions.ts";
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
import type { KeysLocation } from "@/features/keys/connected-keys.tsx";
import type { TableFilter } from "@/features/table/table-view.tsx";
import type { StructureTarget } from "@/features/structure/structure-model.ts";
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

const StructureView = lazy(async () => ({
  default: (await import("@/features/structure/structure-view.tsx")).StructureView,
}));

const UsersView = lazy(async () => ({
  default: (await import("@/features/users/users-view.tsx")).UsersView,
}));

const KeysView = lazy(async () => ({
  default: (await import("@/features/keys/keys-view.tsx")).KeysView,
}));

export type MainPanelProps = {
  tabs: TabsState<SavedTab>;
  connection: Connection | undefined;
  connections: ReadonlyMap<string, Connection>;
  project: Project | undefined;
  /** The filters that table tabs were opened with, by tab id. */
  tableFilters: Readonly<Record<string, TableFilter | undefined>>;
  sidebarCollapsed: boolean;
  onExpandSidebar: () => void;
  onTabsChange: (tabs: TabsState<SavedTab>) => void;
  onNewQuery?: () => void;
  onQueryChange: (tabId: string, sql: string) => void;
  onDiagramChange: (tabId: string, layout: DiagramLayout) => void;
  onStructureChange: (tabId: string, location: StructureTarget) => void;
  onUsersChange: (tabId: string, userId: string | null) => void;
  onKeysChange: (tabId: string, location: Partial<KeysLocation>) => void;
  onOpenTable: (
    connectionId: string,
    table: { id: string; label: string },
    filter?: string,
  ) => void;
  onOpenQuery: (connectionId: string, tableId: string) => void;
  onConnect: (connectionId: string) => void;
  onRefreshConnection: (connectionId: string) => void;
};

export function MainPanel({
  tabs,
  connection,
  connections,
  project,
  tableFilters,
  sidebarCollapsed,
  onExpandSidebar,
  onTabsChange,
  onNewQuery,
  onQueryChange,
  onDiagramChange,
  onStructureChange,
  onUsersChange,
  onKeysChange,
  onOpenTable,
  onOpenQuery,
  onConnect,
  onRefreshConnection,
}: MainPanelProps): React.JSX.Element {
  const activeIndex = tabs.tabs.findIndex((tab) => tab.id === tabs.activeId);
  const [pending, setPending] = useState<ReadonlyMap<string, number>>(new Map());
  const [closing, setClosing] = useState({ open: false, next: tabs, count: 0 });

  const changeTabs = (next: TabsState<SavedTab>): void => {
    const count = discardedChanges(tabs, next, pending);
    if (count === 0) {
      onTabsChange(next);
    } else {
      setClosing({ open: true, next, count });
    }
  };

  const setPendingCount = (tabId: string, count: number): void => {
    setPending((current) => {
      if ((current.get(tabId) ?? 0) === count) {
        return current;
      }
      const next = new Map(current);
      if (count === 0) {
        next.delete(tabId);
      } else {
        next.set(tabId, count);
      }
      return next;
    });
  };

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
            dirty: pending.has(tab.id),
          }))}
          activeId={tabs.activeId}
          onActivate={(id) => {
            onTabsChange({ ...tabs, activeId: id });
          }}
          onClose={(id) => {
            changeTabs(closeTabs(tabs, (tab) => tab.id !== id));
          }}
          onNew={onNewQuery}
          contextMenu={(data) => {
            const tab = tabs.tabs.find((entry) => entry.id === data.id);
            return tab && <WorkspaceTabMenu tab={tab} state={tabs} onChange={changeTabs} />;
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
                  ) : tab.kind === "structure" ? (
                    <StructureView
                      connection={tabConnection}
                      location={tab}
                      onNavigate={(location) => {
                        onStructureChange(tab.id, location);
                      }}
                      onOpenTable={(table) => {
                        onOpenTable(tab.connectionId, table);
                      }}
                      onNewQuery={(tableId) => {
                        onOpenQuery(tab.connectionId, tableId);
                      }}
                      onConnect={() => {
                        onConnect(tab.connectionId);
                      }}
                      onRefreshConnection={() => {
                        onRefreshConnection(tab.connectionId);
                      }}
                      onPendingCountChange={(count) => {
                        setPendingCount(tab.id, count);
                      }}
                    />
                  ) : tab.kind === "users" ? (
                    <UsersView
                      connection={tabConnection}
                      userId={tab.userId}
                      onNavigate={(userId) => {
                        onUsersChange(tab.id, userId);
                      }}
                      onConnect={() => {
                        onConnect(tab.connectionId);
                      }}
                      onPendingCountChange={(count) => {
                        setPendingCount(tab.id, count);
                      }}
                    />
                  ) : tab.kind === "keys" ? (
                    <KeysView
                      connection={tabConnection}
                      location={tab}
                      onNavigate={(location) => {
                        onKeysChange(tab.id, location);
                      }}
                      onPendingCountChange={(count) => {
                        setPendingCount(tab.id, count);
                      }}
                      onRefreshConnection={() => {
                        onRefreshConnection(tab.connectionId);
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
                      openFilter={tableFilters[tab.id]}
                      onConnect={() => {
                        onConnect(tab.connectionId);
                      }}
                      onRefreshConnection={() => {
                        onRefreshConnection(tab.connectionId);
                      }}
                      onPendingCountChange={(count) => {
                        setPendingCount(tab.id, count);
                      }}
                      onOpenTable={(target, filter) => {
                        onOpenTable(tab.connectionId, target, filter);
                      }}
                    />
                  )}
                </Suspense>
              </div>
            )
          );
        })}
      </div>
      <AlertDialog
        open={closing.open}
        onOpenChange={(open) => {
          setClosing((current) => ({ ...current, open }));
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Discard {closing.count.toLocaleString()} Unsaved{" "}
              {closing.count === 1 ? "Change" : "Changes"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Closing throws away the edits that were not saved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setClosing((current) => ({ ...current, open: false }));
                onTabsChange(closing.next);
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
