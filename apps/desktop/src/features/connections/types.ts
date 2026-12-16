import type { ConnectionConfig, Engine, Environment, Project_Serialize } from "@/bindings.gen.ts";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";

export const UNGROUPED = "ungrouped";

export type SchemaNodeKind = "folder" | "table" | "view" | "function" | "column" | "key";

export type SchemaNode = Omit<TreeNode, "children"> & {
  kind: SchemaNodeKind;
  children?: SchemaNode[];
};

export type Connection = {
  id: string;
  name?: string;
  engine: Engine;
  host: string;
  database: string;
  environment?: Environment;
  config: ConnectionConfig;
  schema: SchemaNode[];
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
