import type {
  AiAccess,
  ColumnKey,
  ConnectionConfig,
  ConnectionSecrets,
  DataKind,
  Engine,
  Environment,
  Field,
  HostKey,
  McpFieldChange_Serialize,
  Project_Serialize,
} from "@/bindings.gen.ts";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";

export const UNGROUPED = "ungrouped";

export type SchemaNodeKind =
  "schema" | "folder" | "table" | "view" | "function" | "column" | "keys";

export type SchemaNode = Omit<TreeNode, "children"> & {
  kind: SchemaNodeKind;
  key?: ColumnKey;
  /** What a column holds. */
  data?: DataKind;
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

/** What an AI client filled in. The form starts from it instead of the saved or default values. */
export type ConnectionProposal = {
  id: number;
  client: string | null;
  connection: Connection;
  projectId: string | null;
  changes: McpFieldChange_Serialize[];
};

export type ConnectionDialogRequest = { proposal?: ConnectionProposal } & (
  | ({ kind: "new" } & NewConnectionRequest)
  | { kind: "edit"; connection: Connection; projectId: string | null }
);

export function connectionName(connection: Connection): string {
  return connection.name ?? connection.database;
}

/** A refresh is "connecting" too, but keeps the schema: a tab with unsaved edits must outlive it. */
export function isOpen({ status, schema }: Pick<Connection, "status" | "schema">): boolean {
  return status === "connected" || (status === "connecting" && schema.length > 0);
}

export function statusDot(status: ConnectionStatus): "connected" | "failed" | undefined {
  return status === "connected" || status === "failed" ? status : undefined;
}
