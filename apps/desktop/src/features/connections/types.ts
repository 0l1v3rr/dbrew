import type { Engine } from "@/bindings.gen.ts";
import type { EnvironmentKind } from "@/components/environment-badge.tsx";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";

export const UNGROUPED = "ungrouped";

export type Environment = {
  kind: EnvironmentKind;
  label: string;
};

export type Connection = {
  id: string;
  name?: string;
  engine: Engine;
  host: string;
  database: string;
  environment?: Environment;
  schema: TreeNode[];
};

export type Project = {
  id: string;
  name: string;
  url?: string;
  icon?: string;
};

export type TableSelection = {
  connectionId: string;
  nodeId: string;
};

export type ConnectionLayout = Record<string, string[]>;

export function connectionName(connection: Connection): string {
  return connection.name ?? connection.database;
}
