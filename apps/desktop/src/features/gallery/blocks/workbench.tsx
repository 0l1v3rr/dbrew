import { CircleIcon, FileCodeIcon, PlayIcon, TableIcon } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { ConnectionSummary } from "@/components/connection-summary.tsx";
import { DataGrid } from "@/components/data-grid/data-grid.tsx";
import { usePendingChanges } from "@/components/data-grid/use-pending-changes.ts";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import { PanelHandle } from "@/components/panel-handle.tsx";
import { ProductionBadge } from "@/components/production-badge.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { SqlEditor, type SqlEditorHandle } from "@/components/sql-editor/sql-editor.tsx";
import { StatusBar } from "@/components/status-bar.tsx";
import { Button } from "@/components/ui/button.tsx";
import { ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import { closeTabs, type TabsState } from "@/components/workspace-tabs/tab-actions.ts";
import type { WorkspaceTabData } from "@/components/workspace-tabs/workspace-tab.tsx";
import { WorkspaceTabMenu } from "@/components/workspace-tabs/workspace-tab-menu.tsx";
import { WorkspaceTabs } from "@/components/workspace-tabs/workspace-tabs.tsx";
import { demoConnections } from "@/features/connections/demo-connections.ts";
import { connectionName } from "@/features/connections/types.ts";
import { generateOrders, orderColumns } from "@/features/demo/demo-orders.ts";
import { SchemaBrowser } from "@/features/gallery/blocks/schema-browser.tsx";
import { cn } from "@/lib/utils.ts";

const shopConnections = demoConnections.filter((connection) =>
  ["shop-dev", "shop-test", "shop-prod"].includes(connection.id),
);

const script = `-- Failed orders from yesterday
SELECT o.id, c.email, o.total, o.created_at
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'failed'
  AND o.created_at >= now() - interval '1 day'
ORDER BY o.created_at DESC;
`;

const initialTabs: TabsState<WorkspaceTabData> = {
  tabs: [
    { id: "query", title: "Failed orders", icon: FileCodeIcon, dirty: true },
    { id: "orders", title: "orders", icon: TableIcon },
  ],
  activeId: "query",
};

export function Workbench(): React.JSX.Element {
  const [connectionId, setConnectionId] = useState("shop-dev");
  const [tabs, setTabs] = useState(initialTabs);
  const editorRef = useRef<SqlEditorHandle>(null);
  const rows = useMemo(() => generateOrders(2_000, 7), []);
  const pending = usePendingChanges();
  const current = shopConnections.find((connection) => connection.id === connectionId);
  const production = current?.environment === "production";

  return (
    <div
      className={cn(
        "flex h-[44rem] overflow-hidden rounded-xl border bg-background",
        production && "border-destructive/60",
      )}
    >
      <aside className="hidden w-64 shrink-0 flex-col gap-3 border-r bg-sidebar p-2 text-sidebar-foreground md:flex">
        <ul className="flex flex-col gap-0.5">
          {shopConnections.map((connection) => (
            <li key={connection.id}>
              <button
                type="button"
                aria-pressed={connection.id === connectionId}
                onClick={() => {
                  setConnectionId(connection.id);
                }}
                className={cn(
                  "flex w-full rounded-md px-2 py-1.5 outline-none hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-sidebar-ring/50",
                  connection.id === connectionId && "bg-sidebar-accent",
                )}
              >
                <ConnectionSummary
                  engine={connection.engine}
                  name={connectionName(connection)}
                  host={connection.host}
                  environment={connection.environment}
                />
              </button>
            </li>
          ))}
        </ul>
        <SchemaBrowser
          className="min-h-0 flex-1"
          onOpenTable={(node) => {
            setTabs((state) => ({
              tabs: state.tabs.some((tab) => tab.id === node.id)
                ? state.tabs
                : [...state.tabs, { id: node.id, title: node.label, icon: TableIcon }],
              activeId: node.id,
            }));
          }}
        />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <WorkspaceTabs
          tabs={tabs.tabs}
          activeId={tabs.activeId}
          onActivate={(id) => {
            setTabs({ ...tabs, activeId: id });
          }}
          onClose={(id) => {
            setTabs(closeTabs(tabs, (tab) => tab.id !== id));
          }}
          contextMenu={(tab) => <WorkspaceTabMenu tab={tab} state={tabs} onChange={setTabs} />}
        />
        <ResizablePanelGroup orientation="vertical" className="min-h-0 flex-1">
          <ResizablePanel defaultSize="40" minSize="15">
            <div className="flex h-full flex-col">
              <div className="flex h-10 shrink-0 items-center gap-2 border-b px-2">
                <Tooltip>
                  <TooltipTrigger
                    render={<Button size="sm" />}
                    onClick={() => {
                      editorRef.current?.run();
                    }}
                  >
                    <PlayIcon data-icon="inline-start" />
                    Run
                  </TooltipTrigger>
                  <TooltipContent>
                    Run statement <Shortcut keys={["mod", "enter"]} />
                  </TooltipContent>
                </Tooltip>
                {current?.environment && (
                  <EnvironmentBadge environment={current.environment} className="ml-auto" />
                )}
              </div>
              <SqlEditor
                ref={editorRef}
                defaultValue={script}
                language="pgsql"
                aria-label="Query editor"
                className="min-h-0 flex-1"
                onRun={(statement) => {
                  toast.add({
                    title: "Query ran",
                    description: `${String(statement.split("\n").length)} lines, ${String(rows.length)} rows in 38 ms`,
                    type: "success",
                  });
                }}
              />
            </div>
          </ResizablePanel>
          <PanelHandle />
          <ResizablePanel defaultSize="60" minSize="20">
            <div className="flex h-full flex-col">
              <Tabs defaultValue="results" className="shrink-0 border-b px-2">
                <TabsList variant="line">
                  <TabsTrigger value="results">Results</TabsTrigger>
                  <TabsTrigger value="messages">Messages</TabsTrigger>
                </TabsList>
              </Tabs>
              <DataGrid
                columns={orderColumns}
                rows={rows}
                pendingChanges={pending.changes}
                freezeColumns={1}
                onEdit={pending.edit}
                onDeleteRows={pending.remove}
                onRestoreRows={pending.restore}
                className="min-h-0 flex-1"
              />
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
        <StatusBar>
          <span className="flex items-center gap-1.5">
            <CircleIcon className="size-2 fill-success text-success" />
            Connected
          </span>
          <span>PostgreSQL 17.2</span>
          {production && <ProductionBadge />}
          <span className="ml-auto">{rows.length.toLocaleString()} rows</span>
          {pending.count > 0 && <span className="text-warning">{pending.count} pending</span>}
        </StatusBar>
      </div>
    </div>
  );
}
