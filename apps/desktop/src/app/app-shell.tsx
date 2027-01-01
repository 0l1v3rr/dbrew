import { useMemo, useState } from "react";
import { usePanelRef } from "react-resizable-panels";
import { MainPanel } from "@/app/main-panel.tsx";
import { paletteGroups } from "@/app/palette-groups.tsx";
import { useSavedTabs } from "@/app/use-saved-tabs.ts";
import { closeTabs } from "@/components/workspace-tabs/tab-actions.ts";
import { PanelHandle } from "@/components/panel-handle.tsx";
import { ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { CommandPalette } from "@/features/command-palette/command-palette.tsx";
import { ConnectionSecretsDialog } from "@/features/connections/connection-secrets-dialog.tsx";
import { ConnectionSidebar } from "@/features/connections/connection-sidebar.tsx";
import { HostKeyDialog } from "@/features/connections/host-key-dialog.tsx";
import {
  type Connection,
  type ConnectionDialogRequest,
  connectionName,
} from "@/features/connections/types.ts";
import { useConnectionStore } from "@/features/connections/use-connection-store.ts";
import { useEngines } from "@/features/engines/use-engines.ts";
import { runQuery } from "@/features/query/api.ts";
import { defaultQuery, newQueryTab } from "@/features/query/query-tabs.ts";
import { ConnectionDialog } from "@/features/connection-dialog/connection-dialog.tsx";
import { getPreferences } from "@/features/settings/preferences-store.ts";
import { McpApprovalDialog } from "@/features/mcp/mcp-approval-dialog.tsx";
import { firstDialogRequest } from "@/features/mcp/first-dialog-request.ts";
import { useMcpApprovals } from "@/features/mcp/use-mcp-approvals.ts";
import { useMcpConnectionDrafts } from "@/features/mcp/use-mcp-connection-drafts.ts";
import { useMcpDiagrams } from "@/features/mcp/use-mcp-diagrams.ts";
import { SettingsDialog } from "@/features/settings/settings-dialog.tsx";
import { CreateDatabaseForm } from "@/features/structure/create-database-form.tsx";
import { describeForm } from "@/features/structure/structure-form-model.ts";
import { locationOf, type StructureTarget } from "@/features/structure/structure-model.ts";
import type { TableFilter } from "@/features/table/table-view.tsx";
import { useUpdateCheck } from "@/features/updates/use-update-check.ts";
import type { SettingsPageId } from "@/features/settings/settings-items.tsx";
import { useHotkey } from "@/hooks/use-hotkey.ts";
import { errorMessage } from "@/lib/error-message.ts";

export function AppShell(): React.JSX.Element {
  const store = useConnectionStore();
  const mcpApprovals = useMcpApprovals();
  const mcpDrafts = useMcpConnectionDrafts();
  const engines = useEngines();
  useUpdateCheck();
  const [connectionDialog, setConnectionDialog] = useState<ConnectionDialogRequest | null>(null);
  const [creatingDatabaseOn, setCreatingDatabaseOn] = useState<Connection | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [tableFilters, setTableFilters] = useState<Record<string, TableFilter | undefined>>({});
  const sidebar = usePanelRef();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [settingsPage, setSettingsPage] = useState<SettingsPageId | null>(null);
  const [activeConnectionId, setActiveConnectionId] = useState<string | null>("shop-dev");
  const [savedTabs, setTabs] = useSavedTabs();
  useMcpDiagrams(savedTabs.tabs);
  const tabs = useMemo(
    () =>
      store.loaded
        ? closeTabs(savedTabs, (tab) => store.connections.has(tab.connectionId))
        : savedTabs,
    [savedTabs, store.loaded, store.connections],
  );

  const activeTab = tabs.tabs.find((tab) => tab.id === tabs.activeId);
  const connectionId = activeTab?.connectionId ?? activeConnectionId;
  const connection = connectionId ? store.connections.get(connectionId) : undefined;
  const keysNode = connection?.schema.find((node) => node.kind === "keys");
  const selection =
    activeTab?.kind === "table"
      ? activeTab
      : activeTab?.kind === "keys" && keysNode
        ? { connectionId: activeTab.connectionId, nodeId: keysNode.id }
        : null;
  const project = store.projects.find((entry) =>
    store.layout[entry.id]?.includes(connectionId ?? ""),
  );
  const { secretRequest, hostKeyRequest } = store;
  if (!connectionDialog && store.loaded) {
    const proposed = firstDialogRequest(mcpDrafts.drafts, store.connections);
    if (proposed) {
      setConnectionDialog(proposed);
    }
  }
  const asking = secretRequest ? store.connections.get(secretRequest.connectionId) : undefined;

  function openQuery(queryConnectionId: string, table: string | null): void {
    const engineId = store.connections.get(queryConnectionId)?.engine;
    const language = engines.find((engine) => engine.id === engineId)?.language ?? "sql";
    const tab = newQueryTab(
      tabs.tabs,
      queryConnectionId,
      table,
      defaultQuery(language, table, getPreferences().rowLimit),
    );
    setTabs((current) => ({ tabs: [...current.tabs, tab], activeId: tab.id }));
    setActiveConnectionId(queryConnectionId);
  }

  function openTable(
    tableConnectionId: string,
    node: { id: string; label: string },
    filter?: string,
  ): void {
    const id = `${tableConnectionId}:${node.id}`;
    setTableFilters((current) => ({
      ...current,
      [id]: filter === undefined ? undefined : { filter },
    }));
    setTabs((current) => ({
      tabs: current.tabs.some((tab) => tab.id === id)
        ? current.tabs
        : [
            ...current.tabs,
            {
              kind: "table",
              id,
              title: node.label,
              connectionId: tableConnectionId,
              nodeId: node.id,
            },
          ],
      activeId: id,
    }));
    setActiveConnectionId(tableConnectionId);
  }

  function openDiagram(diagramConnectionId: string, name: string): void {
    const id = `${diagramConnectionId}:diagram`;
    setTabs((current) => ({
      tabs: current.tabs.some((tab) => tab.id === id)
        ? current.tabs
        : [
            ...current.tabs,
            {
              kind: "diagram",
              id,
              title: `${name} Diagram`,
              connectionId: diagramConnectionId,
              hiddenTables: [],
              keysOnly: false,
              positions: {},
            },
          ],
      activeId: id,
    }));
    setActiveConnectionId(diagramConnectionId);
  }

  function openStructure(
    structureConnectionId: string,
    name: string,
    location?: StructureTarget,
  ): void {
    const id = `${structureConnectionId}:structure`;
    setTabs((current) => ({
      tabs: current.tabs.some((tab) => tab.id === id)
        ? current.tabs.map((tab) =>
            tab.kind === "structure" && tab.id === id ? { ...tab, ...location } : tab,
          )
        : [
            ...current.tabs,
            {
              kind: "structure",
              id,
              title: `${name} Structure`,
              connectionId: structureConnectionId,
              schemaId: null,
              tableId: null,
              section: "relations",
              itemId: null,
              ...location,
            },
          ],
      activeId: id,
    }));
    setActiveConnectionId(structureConnectionId);
  }

  function openUsers(usersConnectionId: string, name: string): void {
    const id = `${usersConnectionId}:users`;
    setTabs((current) => ({
      tabs: current.tabs.some((tab) => tab.id === id)
        ? current.tabs
        : [
            ...current.tabs,
            {
              kind: "users",
              id,
              title: `${name} Users`,
              connectionId: usersConnectionId,
              userId: null,
            },
          ],
      activeId: id,
    }));
    setActiveConnectionId(usersConnectionId);
  }

  function openKeys(keysConnectionId: string, name: string): void {
    const id = `${keysConnectionId}:keys`;
    setTabs((current) => ({
      tabs: current.tabs.some((tab) => tab.id === id)
        ? current.tabs
        : [
            ...current.tabs,
            {
              kind: "keys",
              id,
              title: `${name} Keys`,
              connectionId: keysConnectionId,
              filter: "",
              keyKind: null,
              key: null,
            },
          ],
      activeId: id,
    }));
    setActiveConnectionId(keysConnectionId);
  }

  function showDatabase(serverConnectionId: string, database: string): void {
    store
      .addDatabase(serverConnectionId, database)
      .then(setActiveConnectionId, (error: unknown) => {
        toast.add({
          title: `Created ${database}, but could not add a connection to it`,
          description: errorMessage(error),
          type: "error",
        });
      });
  }

  function openConnection(opened: Connection): void {
    if (opened.status === "disconnected" || opened.status === "failed") {
      void store.connect(opened.id);
    }
    const engine = engines.find((entry) => entry.id === opened.engine);
    if (engine?.language === "redis") {
      openKeys(opened.id, connectionName(opened));
    } else {
      openStructure(opened.id, connectionName(opened));
    }
  }

  function newProject(): void {
    store.addProject().then(
      (projectId) => {
        setSettingsPage(`project:${projectId}`);
      },
      (error: unknown) => {
        toast.add({
          title: "Could not create the project",
          description: errorMessage(error),
          type: "error",
        });
      },
    );
  }

  function toggleSidebar(): void {
    if (sidebar.current?.isCollapsed()) {
      sidebar.current.expand();
    } else {
      sidebar.current?.collapse();
    }
  }

  useHotkey({ key: "k", mod: true, capture: true }, () => {
    const inDialog = document.querySelector("[role=dialog], [role=alertdialog]") !== null;
    setPaletteOpen((current) => !current && !inDialog);
  });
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
            selection={selection}
            onActivateConnection={(next) => {
              setActiveConnectionId(next.id);
            }}
            onOpenNode={(next, node) => {
              openTable(next.id, node);
            }}
            onViewDiagram={(next) => {
              openDiagram(next.id, connectionName(next));
            }}
            onViewStructure={(next, node) => {
              openStructure(next.id, connectionName(next), node && locationOf(next.schema, node));
            }}
            onViewUsers={(next) => {
              openUsers(next.id, connectionName(next));
            }}
            onViewKeys={(next) => {
              openKeys(next.id, connectionName(next));
            }}
            onCreateDatabase={setCreatingDatabaseOn}
            onNewQuery={(next, node) => {
              openQuery(next.id, node?.id ?? null);
            }}
            onOpenSettings={() => {
              setSettingsPage("general");
            }}
            onOpenProjectSettings={(projectId) => {
              setSettingsPage(`project:${projectId}`);
            }}
            onNewProject={newProject}
            onNewConnection={(request) => {
              setConnectionDialog({ kind: "new", ...request });
            }}
            onEditConnection={(editing, projectId) => {
              setConnectionDialog({ kind: "edit", connection: editing, projectId });
            }}
            onSearch={() => {
              setPaletteOpen(true);
            }}
            onCollapse={toggleSidebar}
          />
        </ResizablePanel>
        <PanelHandle />
        <ResizablePanel minSize={480}>
          <MainPanel
            tabs={tabs}
            connection={connection}
            connections={store.connections}
            project={project}
            tableFilters={tableFilters}
            sidebarCollapsed={sidebarCollapsed}
            onExpandSidebar={toggleSidebar}
            onTabsChange={setTabs}
            onNewQuery={
              connection &&
              (() => {
                openQuery(connection.id, null);
              })
            }
            onQueryChange={(tabId, sql) => {
              setTabs((current) => ({
                ...current,
                tabs: current.tabs.map((tab) =>
                  tab.kind === "query" && tab.id === tabId ? { ...tab, sql } : tab,
                ),
              }));
            }}
            onDiagramChange={(tabId, layout) => {
              setTabs((current) => ({
                ...current,
                tabs: current.tabs.map((tab) =>
                  tab.kind === "diagram" && tab.id === tabId ? { ...tab, ...layout } : tab,
                ),
              }));
            }}
            onStructureChange={(tabId, location) => {
              setTabs((current) => ({
                ...current,
                tabs: current.tabs.map((tab) =>
                  tab.kind === "structure" && tab.id === tabId ? { ...tab, ...location } : tab,
                ),
              }));
            }}
            onUsersChange={(tabId, userId) => {
              setTabs((current) => ({
                ...current,
                tabs: current.tabs.map((tab) =>
                  tab.kind === "users" && tab.id === tabId ? { ...tab, userId } : tab,
                ),
              }));
            }}
            onKeysChange={(tabId, location) => {
              setTabs((current) => ({
                ...current,
                tabs: current.tabs.map((tab) =>
                  tab.kind === "keys" && tab.id === tabId ? { ...tab, ...location } : tab,
                ),
              }));
            }}
            onOpenTable={openTable}
            onOpenQuery={openQuery}
            onConnect={(id) => void store.connect(id)}
            onRefreshConnection={(id) => void store.refresh(id)}
          />
        </ResizablePanel>
      </ResizablePanelGroup>
      <CommandPalette
        open={paletteOpen}
        groups={
          paletteOpen
            ? paletteGroups({
                tabs: tabs.tabs,
                connections: [...store.connections.values()],
                active: connection,
                projectOf: ({ id }) =>
                  store.projects.find((entry) => store.layout[entry.id]?.includes(id))?.name,
                onPickTab: (tab) => {
                  setTabs((current) => ({ ...current, activeId: tab.id }));
                  setActiveConnectionId(tab.connectionId);
                },
                onOpenTable: (next, table) => {
                  openTable(next.id, table);
                },
                onOpenStructure: (next, table) => {
                  openStructure(
                    next.id,
                    connectionName(next),
                    table && locationOf(next.schema, table),
                  );
                },
                onOpenConnection: openConnection,
                onNewQuery: (next) => {
                  openQuery(next.id, null);
                },
                onNewConnection: () => {
                  setConnectionDialog({ kind: "new" });
                },
                onNewProject: newProject,
                onOpenSettings: () => {
                  setSettingsPage("general");
                },
              })
            : []
        }
        onOpenChange={setPaletteOpen}
      />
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
          if (connectionDialog?.proposal) {
            mcpDrafts.answer(connectionDialog.proposal.id, saved.id);
          }
        }}
        onClose={() => {
          if (connectionDialog?.proposal) {
            mcpDrafts.answer(connectionDialog.proposal.id, null);
          }
          setConnectionDialog(null);
        }}
      />
      {creatingDatabaseOn && (
        <CreateDatabaseForm
          connection={creatingDatabaseOn}
          onRun={async (change, sql) => {
            await runQuery(creatingDatabaseOn.id, crypto.randomUUID(), sql);
            toast.add({ title: describeForm(change), type: "success" });
            if (change.kind === "createDatabase") {
              showDatabase(creatingDatabaseOn.id, change.name);
            }
          }}
          onClose={() => {
            setCreatingDatabaseOn(null);
          }}
        />
      )}
      <ConnectionSecretsDialog
        fields={secretRequest?.fields ?? null}
        title={asking ? `Connect to ${connectionName(asking)}` : "Connect"}
        actionLabel="Connect"
        onSubmit={(secrets) => {
          store.dismissSecretRequest();
          if (secretRequest) {
            void store.connect(secretRequest.connectionId, secrets);
          }
        }}
        onClose={store.dismissSecretRequest}
      />
      <HostKeyDialog
        hostKey={hostKeyRequest?.hostKey ?? null}
        actionLabel="Trust and Connect"
        onTrust={(fingerprint) => {
          store.dismissHostKeyRequest();
          if (hostKeyRequest) {
            void store.connect(hostKeyRequest.connectionId, hostKeyRequest.secrets, fingerprint);
          }
        }}
        onClose={store.dismissHostKeyRequest}
      />
      <McpApprovalDialog approval={mcpApprovals.approval} onAnswer={mcpApprovals.answer} />
    </div>
  );
}
