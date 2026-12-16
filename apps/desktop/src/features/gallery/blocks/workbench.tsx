import { CircleIcon, FileCodeIcon, PlayIcon, TableIcon } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { DataGrid } from "@/components/data-grid/data-grid.tsx";
import { usePendingChanges } from "@/components/data-grid/use-pending-changes.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { EnvironmentBadge, type EnvironmentKind } from "@/components/environment-badge.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { SqlEditor, type SqlEditorHandle } from "@/components/sql-editor/sql-editor.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable.tsx";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@/components/ui/sidebar.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";
import type { WorkspaceTabData } from "@/components/workspace-tabs/workspace-tab.tsx";
import { WorkspaceTabs } from "@/components/workspace-tabs/workspace-tabs.tsx";
import { WorkspaceTabMenu } from "@/features/gallery/blocks/workspace-tab-menu.tsx";
import { SchemaBrowser } from "@/features/gallery/blocks/schema-browser.tsx";
import { generateOrders, orderColumns } from "@/features/gallery/sections/orders-data.ts";
import { cn } from "@/lib/utils.ts";

const environments: { kind: EnvironmentKind; label: string; host: string }[] = [
  { kind: "development", label: "dev", host: "localhost:5432" },
  { kind: "testing", label: "test", host: "test-db.internal:5432" },
  { kind: "production", label: "prod", host: "db.shop.internal:5432" },
];

const script = `-- Failed orders from yesterday
SELECT o.id, c.email, o.total, o.created_at
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'failed'
  AND o.created_at >= now() - interval '1 day'
ORDER BY o.created_at DESC;
`;

const initialTabs: WorkspaceTabData[] = [
  { id: "query", title: "Failed orders", icon: FileCodeIcon, dirty: true },
  { id: "orders", title: "orders", icon: TableIcon },
];

export function Workbench(): React.JSX.Element {
  const [environment, setEnvironment] = useState<EnvironmentKind>("development");
  const [tabs, setTabs] = useState(initialTabs);
  const [activeTab, setActiveTab] = useState<string | null>("query");

  function keepTabs(next: WorkspaceTabData[]): void {
    setTabs(next);
    if (!next.some((tab) => tab.id === activeTab)) {
      setActiveTab(next.at(-1)?.id ?? null);
    }
  }
  const editorRef = useRef<SqlEditorHandle>(null);
  const rows = useMemo(() => generateOrders(2_000, 7), []);
  const pending = usePendingChanges();
  const current = environments.find((entry) => entry.kind === environment) ?? environments[0];
  const production = environment === "production";

  return (
    <div
      className={cn(
        "flex h-[44rem] overflow-hidden rounded-xl border bg-background",
        production && "border-destructive/60",
      )}
    >
      <SidebarProvider className="hidden min-h-0 w-auto md:flex">
        <Sidebar collapsible="none" className="hidden w-64 border-r md:flex">
          <SidebarHeader className="flex-row items-center gap-2 border-b p-3">
            <EngineIcon engine="postgres" />
            <div className="flex min-w-0 flex-col">
              <span className="text-sm font-medium">Shop</span>
              <span className="truncate font-mono text-xs text-muted-foreground">
                {current?.host}
              </span>
            </div>
          </SidebarHeader>
          <SidebarContent className="gap-0">
            <SidebarGroup>
              <SidebarGroupLabel>Environments</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {environments.map((entry) => (
                    <SidebarMenuItem key={entry.kind}>
                      <SidebarMenuButton
                        size="sm"
                        isActive={entry.kind === environment}
                        onClick={() => {
                          setEnvironment(entry.kind);
                        }}
                      >
                        <span>Shop</span>
                        <EnvironmentBadge
                          kind={entry.kind}
                          label={entry.label}
                          className="ml-auto"
                        />
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
            <SidebarGroup className="min-h-0 flex-1">
              <SchemaBrowser
                className="h-full"
                onOpenTable={(node) => {
                  if (!tabs.some((tab) => tab.id === node.id)) {
                    setTabs([...tabs, { id: node.id, title: node.label, icon: TableIcon }]);
                  }
                  setActiveTab(node.id);
                }}
              />
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
      </SidebarProvider>
      <div className="flex min-w-0 flex-1 flex-col">
        {production && (
          <div className="flex h-7 shrink-0 items-center justify-center gap-2 bg-destructive/10 px-2 text-xs font-medium text-destructive">
            <span className="truncate">Production: changes affect real data</span>
          </div>
        )}
        <WorkspaceTabs
          tabs={tabs}
          activeId={activeTab}
          onActivate={setActiveTab}
          onClose={(id) => {
            keepTabs(tabs.filter((tab) => tab.id !== id));
          }}
          contextMenu={(tab) => (
            <WorkspaceTabMenu
              onClose={() => {
                keepTabs(tabs.filter((other) => other.id !== tab.id));
              }}
              onCloseOthers={() => {
                keepTabs([tab]);
              }}
              onCloseAll={() => {
                keepTabs([]);
              }}
              onDuplicate={() => {
                const id = `${tab.id}-${String(Date.now())}`;
                setTabs([...tabs, { ...tab, id, title: `${tab.title} (copy)` }]);
                setActiveTab(id);
              }}
            />
          )}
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
                {current && (
                  <EnvironmentBadge kind={current.kind} label={current.label} className="ml-auto" />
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
          <ResizableHandle />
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
        <footer className="flex h-7 shrink-0 items-center gap-4 border-t bg-muted/30 px-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <CircleIcon className="size-2 fill-success text-success" />
            Connected
          </span>
          <span>PostgreSQL 17.2</span>
          <span className="ml-auto tabular-nums">{rows.length.toLocaleString()} rows</span>
          {pending.count > 0 && (
            <span className="text-warning tabular-nums">{pending.count} pending</span>
          )}
        </footer>
      </div>
    </div>
  );
}
