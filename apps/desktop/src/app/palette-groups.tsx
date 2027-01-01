import { FileCodeIcon, FolderPlusIcon, SettingsIcon } from "lucide-react";
import { tabIcons } from "@/app/tab-icons.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import { PlugPlusIcon } from "@/components/plug-plus-icon.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import type { PaletteGroup } from "@/features/command-palette/command-palette.tsx";
import { tablesOf } from "@/features/command-palette/table-items.ts";
import { schemaIcons } from "@/features/connections/schema-icons.ts";
import { type Connection, connectionName, type SchemaNode } from "@/features/connections/types.ts";
import type { SavedTab } from "@/features/settings/api.ts";

export type PaletteContext = {
  tabs: readonly SavedTab[];
  connections: readonly Connection[];
  /** Its tables come first. */
  active: Connection | undefined;
  projectOf: (connection: Connection) => string | undefined;
  onPickTab: (tab: SavedTab) => void;
  onOpenTable: (connection: Connection, table: SchemaNode) => void;
  /** Of one table, or of the whole connection. */
  onOpenStructure: (connection: Connection, table?: SchemaNode) => void;
  onOpenConnection: (connection: Connection) => void;
  onNewQuery: (connection: Connection) => void;
  onNewConnection: () => void;
  onNewProject: () => void;
  onOpenSettings: () => void;
};

function badge({ environment }: Connection): React.ReactNode {
  return environment && <EnvironmentBadge environment={environment} />;
}

export function paletteGroups({
  tabs,
  connections,
  active,
  projectOf,
  onPickTab,
  onOpenTable,
  onOpenStructure,
  onOpenConnection,
  onNewQuery,
  onNewConnection,
  onNewProject,
  onOpenSettings,
}: PaletteContext): PaletteGroup[] {
  const byId = new Map(connections.map((connection) => [connection.id, connection]));
  const activeFirst = [
    ...connections.filter((connection) => connection.id === active?.id),
    ...connections.filter((connection) => connection.id !== active?.id),
  ];

  const tables = activeFirst.flatMap((connection) =>
    tablesOf(connection.schema).map(({ node, schema }) => ({
      connection,
      node,
      detail: [connectionName(connection), schema].filter(Boolean).join(" / "),
    })),
  );

  return [
    {
      heading: "Open Tabs",
      items: tabs.flatMap((tab) => {
        const connection = byId.get(tab.connectionId);
        const Icon = tabIcons[tab.kind];
        return connection
          ? [
              {
                id: `tab:${tab.id}`,
                label: tab.title,
                detail: connectionName(connection),
                icon: <Icon />,
                trailing: badge(connection),
                onSelect: () => {
                  onPickTab(tab);
                },
              },
            ]
          : [];
      }),
    },
    {
      heading: "Tables",
      items: tables.map(({ connection, node, detail }) => {
        const Icon = schemaIcons[node.kind === "view" ? "view" : "table"];
        return {
          id: `table:${connection.id}:${node.id}`,
          label: node.label,
          detail,
          keywords: projectOf(connection),
          icon: <Icon />,
          trailing: badge(connection),
          onSelect: () => {
            onOpenTable(connection, node);
          },
        };
      }),
    },
    {
      heading: "Connections",
      items: connections.map((connection) => ({
        id: `connection:${connection.id}`,
        label: connectionName(connection),
        detail: [projectOf(connection), connection.host].filter(Boolean).join(" / "),
        keywords: connection.database,
        icon: <EngineIcon engine={connection.engine} size="sm" />,
        trailing: badge(connection),
        onSelect: () => {
          onOpenConnection(connection);
        },
      })),
    },
    {
      heading: "Structure",
      typedOnly: true,
      items: tables.map(({ connection, node, detail }) => ({
        id: `structure:${connection.id}:${node.id}`,
        label: node.label,
        detail,
        keywords: `structure ${projectOf(connection) ?? ""}`,
        icon: <tabIcons.structure />,
        trailing: badge(connection),
        onSelect: () => {
          onOpenStructure(connection, node);
        },
      })),
    },
    {
      heading: "Actions",
      items: [
        ...(active
          ? [
              {
                id: "action:query",
                label: "New Query",
                detail: connectionName(active),
                icon: <FileCodeIcon />,
                onSelect: () => {
                  onNewQuery(active);
                },
              },
            ]
          : []),
        ...(active && tables.some(({ connection }) => connection.id === active.id)
          ? [
              {
                id: "action:structure",
                label: "Structure",
                detail: connectionName(active),
                icon: <tabIcons.structure />,
                onSelect: () => {
                  onOpenStructure(active);
                },
              },
            ]
          : []),
        {
          id: "action:connection",
          label: "New Connection",
          icon: <PlugPlusIcon />,
          trailing: <Shortcut keys={["mod", "shift", "n"]} />,
          onSelect: onNewConnection,
        },
        {
          id: "action:project",
          label: "New Project",
          icon: <FolderPlusIcon />,
          onSelect: onNewProject,
        },
        {
          id: "action:settings",
          label: "Settings",
          icon: <SettingsIcon />,
          trailing: <Shortcut keys={["mod", ","]} />,
          onSelect: onOpenSettings,
        },
      ],
    },
  ];
}
