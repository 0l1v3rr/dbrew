import { useState } from "react";
import { usePanelRef } from "react-resizable-panels";
import { MainPanel, type TableTab } from "@/app/main-panel.tsx";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable.tsx";
import { ConnectionSidebar } from "@/features/connections/connection-sidebar.tsx";
import type { ConnectionDialogRequest } from "@/features/connections/types.ts";
import { useConnectionStore } from "@/features/connections/use-connection-store.ts";
import { useEngines } from "@/features/engines/use-engines.ts";
import { ConnectionDialog } from "@/features/connection-dialog/connection-dialog.tsx";
import { SettingsDialog } from "@/features/settings/settings-dialog.tsx";
import type { SettingsPageId } from "@/features/settings/settings-items.tsx";
import { useHotkey } from "@/hooks/use-hotkey.ts";

export function AppShell(): React.JSX.Element {
  const store = useConnectionStore();
  const engines = useEngines();
  const [connectionDialog, setConnectionDialog] = useState<ConnectionDialogRequest | null>(null);
  const sidebar = usePanelRef();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [settingsPage, setSettingsPage] = useState<SettingsPageId | null>(null);
  const [activeConnectionId, setActiveConnectionId] = useState<string | null>("shop-dev");
  const [tabs, setTabs] = useState<TableTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

  const activeTab = tabs.find((tab) => tab.id === activeTabId);
  const connectionId = activeTab?.connectionId ?? activeConnectionId;
  const connection = connectionId ? store.connections.get(connectionId) : undefined;
  const project = store.projects.find((entry) =>
    store.layout[entry.id]?.includes(connectionId ?? ""),
  );

  function toggleSidebar(): void {
    if (sidebar.current?.isCollapsed()) {
      sidebar.current.expand();
    } else {
      sidebar.current?.collapse();
    }
  }

  useHotkey({ key: "b", mod: true }, toggleSidebar);
  useHotkey({ key: ",", mod: true }, () => {
    setSettingsPage((current) => current ?? "general");
  });
  useHotkey({ key: "n", mod: true, shift: true }, () => {
    setConnectionDialog((current) => current ?? { kind: "new" });
  });

  return (
    <div className="h-screen">
      <ResizablePanelGroup orientation="horizontal">
        <ResizablePanel
          panelRef={sidebar}
          defaultSize={280}
          minSize={220}
          maxSize={440}
          collapsible
          collapsedSize={0}
          onResize={(size) => {
            setSidebarCollapsed(size.inPixels === 0);
          }}
        >
          <ConnectionSidebar
            store={store}
            selection={activeTab ?? null}
            onActivateConnection={(next) => {
              setActiveConnectionId(next.id);
            }}
            onOpenNode={(next, node) => {
              const id = `${next.id}:${node.id}`;
              if (!tabs.some((tab) => tab.id === id)) {
                setTabs([
                  ...tabs,
                  { id, title: node.label, connectionId: next.id, nodeId: node.id },
                ]);
              }
              setActiveConnectionId(next.id);
              setActiveTabId(id);
            }}
            onOpenSettings={() => {
              setSettingsPage("general");
            }}
            onOpenProjectSettings={(projectId) => {
              setSettingsPage(`project:${projectId}`);
            }}
            onNewConnection={(request) => {
              setConnectionDialog({ kind: "new", ...request });
            }}
            onEditConnection={(editing, projectId) => {
              setConnectionDialog({ kind: "edit", connection: editing, projectId });
            }}
            onCollapse={toggleSidebar}
          />
        </ResizablePanel>
        <ResizableHandle className="transition-colors data-[separator=active]:bg-primary data-[separator=hover]:bg-primary" />
        <ResizablePanel minSize={480}>
          <MainPanel
            tabs={tabs}
            activeTabId={activeTabId}
            connection={connection}
            project={project}
            sidebarCollapsed={sidebarCollapsed}
            onExpandSidebar={toggleSidebar}
            onActivateTab={setActiveTabId}
            onCloseTab={(id) => {
              const next = tabs.filter((tab) => tab.id !== id);
              setTabs(next);
              if (id === activeTabId) {
                setActiveTabId(next.at(-1)?.id ?? null);
              }
            }}
          />
        </ResizablePanel>
      </ResizablePanelGroup>
      <SettingsDialog page={settingsPage} store={store} onPageChange={setSettingsPage} />
      <ConnectionDialog
        request={connectionDialog}
        engines={engines}
        projects={store.projects}
        onSave={async (input, secrets) => {
          const saved =
            connectionDialog?.kind === "edit"
              ? await store.updateConnection(connectionDialog.connection.id, input, secrets)
              : await store.createConnection(input, secrets);
          setActiveConnectionId(saved.id);
        }}
        onClose={() => {
          setConnectionDialog(null);
        }}
      />
    </div>
  );
}
