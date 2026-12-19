import type {
  AiAccess,
  ColumnKey,
  ConnectionConfig,
  ConnectionSecrets,
  Engine,
  Environment,
  Field,
  HostKey,
  Project_Serialize,
} from "@/bindings.gen.ts";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";

export const UNGROUPED = "ungrouped";

export type SchemaNodeKind = "folder" | "table" | "view" | "function" | "column" | "key";

export type SchemaNode = Omit<TreeNode, "children"> & {
  kind: SchemaNodeKind;
  key?: ColumnKey;
  children?: SchemaNode[];
};

export type ConnectionStatus = "disconnected" | "connecting" | "connected" | "failed";

export type Connection = {
  id: string;
  name?: string;
  engine: Engine;
  host: string;
  database: string;
  environment?: Environment;
  aiAccess: AiAccess;
  config: ConnectionConfig;
  schema: SchemaNode[];
  status: ConnectionStatus;
  error?: string;
};

export type SecretRequest = {
  connectionId: string;
  fields: Field[];
};

export type HostKeyRequest = {
  connectionId: string;
  hostKey: HostKey;
  secrets?: ConnectionSecrets;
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

export function statusDot(status: ConnectionStatus): "connected" | "failed" | undefined {
  return status === "connected" || status === "failed" ? status : undefined;
}
