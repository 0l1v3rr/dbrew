import type { ConnectionConfig, Engine, Project_Serialize } from "@/bindings.gen.ts";
import type { EnvironmentKind } from "@/components/environment-badge.tsx";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";

export const UNGROUPED = "ungrouped";

export type Environment = {
  kind: EnvironmentKind;
  label: string;
};

export const environmentLabels: Record<EnvironmentKind, string> = {
  development: "dev",
  testing: "test",
  production: "prod",
};

export type Connection = {
  id: string;
  name?: string;
  engine: Engine;
  host: string;
  database: string;
  environment?: Environment;
  config: ConnectionConfig;
  schema: TreeNode[];
};

export type Project = Project_Serialize;

export type TableSelection = {
  connectionId: string;
  nodeId: string;
};

export type ConnectionLayout = Record<string, string[]>;

export type NewConnectionRequest = {
  engine?: Engine;
  projectId?: string;
};

export type ConnectionDialogRequest =
  | ({ kind: "new" } & NewConnectionRequest)
  | { kind: "edit"; connection: Connection; projectId: string | null };

export function connectionName(connection: Connection): string {
  return connection.name ?? connection.database;
}
