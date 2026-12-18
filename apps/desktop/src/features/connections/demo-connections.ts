import {
  DatabaseIcon,
  FolderIcon,
  HashIcon,
  KeyRoundIcon,
  TableIcon,
  TypeIcon,
} from "lucide-react";
import type {
  ConnectionConfig_Serialize,
  Environment,
  Connection as StoredConnection,
} from "@/bindings.gen.ts";
import { toConnection } from "@/features/connections/to-connection.ts";
import type {
  Connection,
  ConnectionLayout,
  Project,
  SchemaNode,
} from "@/features/connections/types.ts";
import { demoSchema } from "@/features/demo/demo-schema.ts";

function table(name: string, columns: [name: string, type: string][]): SchemaNode {
  return {
    id: name,
    label: name,
    kind: "table",
    icon: TableIcon,
    children: columns.map(([column, type], index) => ({
      id: `${name}.${column}`,
      label: column,
      kind: "column",
      detail: type,
      icon: index === 0 ? KeyRoundIcon : type.startsWith("int") ? HashIcon : TypeIcon,
    })),
  };
}

const analyticsSchema: SchemaNode[] = [
  table("events", [
    ["id", "bigint"],
    ["name", "varchar(64)"],
    ["user_id", "int"],
    ["created_at", "datetime"],
  ]),
  table("page_views", [
    ["id", "bigint"],
    ["path", "varchar(255)"],
    ["duration_ms", "int"],
  ]),
];

const blogSchema: SchemaNode[] = [
  table("posts", [
    ["id", "integer"],
    ["title", "text"],
    ["body", "text"],
  ]),
  table("tags", [
    ["id", "integer"],
    ["name", "text"],
  ]),
];

const cacheKeys: SchemaNode[] = [
  {
    id: "db0",
    label: "db0",
    kind: "folder",
    icon: DatabaseIcon,
    children: [
      {
        id: "db0.session",
        label: "session:*",
        kind: "folder",
        icon: FolderIcon,
        children: [
          {
            id: "db0.session.1",
            label: "session:7f3a",
            kind: "key",
            detail: "hash",
            icon: KeyRoundIcon,
          },
          {
            id: "db0.session.2",
            label: "session:91bc",
            kind: "key",
            detail: "hash",
            icon: KeyRoundIcon,
          },
        ],
      },
      {
        id: "db0.rate",
        label: "rate_limit:api",
        kind: "key",
        detail: "string",
        icon: KeyRoundIcon,
      },
    ],
  },
];

export const demoProjects: Project[] = [
  { id: "shop", name: "Shop", url: "https://shop.example.com", icon: null },
  { id: "analytics", name: "Analytics", url: null, icon: null },
  { id: "blog", name: "Blog", url: "https://blog.example.com", icon: null },
];

function server(host: string, port: number, database: string | number): ConnectionConfig_Serialize {
  return {
    endpoint: { kind: "server", host, port, ssh: null },
    authMethod: "password",
    values: { database, user: "dbrew" },
    savedSecrets: ["password"],
  };
}

function demo(
  stored: Omit<StoredConnection, "projectId" | "name" | "environment" | "aiAccess"> & {
    name?: string;
    environment?: Environment;
  },
  schema: SchemaNode[],
): Connection {
  return {
    ...toConnection({
      ...stored,
      projectId: null,
      name: stored.name ?? null,
      environment: stored.environment ?? null,
      aiAccess: "read",
    }),
    schema,
    status: "connected",
  };
}

export const demoConnections: Connection[] = [
  demo(
    {
      id: "shop-dev",
      engine: "postgres",
      environment: "development",
      config: server("localhost", 5432, "shop"),
    },
    demoSchema,
  ),
  demo(
    {
      id: "shop-test",
      engine: "postgres",
      environment: "testing",
      config: server("test-db.internal", 5432, "shop"),
    },
    demoSchema,
  ),
  demo(
    {
      id: "shop-prod",
      name: "Shop Production",
      engine: "postgres",
      environment: "production",
      config: server("db.shop.internal", 5432, "shop"),
    },
    demoSchema,
  ),
  demo(
    {
      id: "shop-cache",
      name: "Sessions",
      engine: "redis",
      environment: "production",
      config: server("cache.shop.internal", 6379, 0),
    },
    cacheKeys,
  ),
  demo(
    {
      id: "analytics-staging",
      engine: "mysql",
      environment: "testing",
      config: server("staging.analytics.internal", 3306, "analytics"),
    },
    analyticsSchema,
  ),
  demo(
    {
      id: "analytics-prod",
      engine: "mysql",
      environment: "production",
      config: server("analytics.internal", 3306, "analytics"),
    },
    analyticsSchema,
  ),
  demo(
    {
      id: "blog-local",
      engine: "sqlite",
      config: {
        endpoint: { kind: "file", path: "~/Projects/blog/blog.sqlite" },
        authMethod: null,
        values: {},
        savedSecrets: [],
      },
    },
    blogSchema,
  ),
  demo(
    {
      id: "local-postgres",
      name: "Local Postgres",
      engine: "postgres",
      config: server("localhost", 5432, "postgres"),
    },
    demoSchema,
  ),
  demo(
    {
      id: "local-redis",
      name: "Local Redis",
      engine: "redis",
      environment: "development",
      config: server("localhost", 6379, 0),
    },
    cacheKeys,
  ),
];

export const demoLayout: ConnectionLayout = {
  shop: ["shop-dev", "shop-test", "shop-prod", "shop-cache"],
  analytics: ["analytics-staging", "analytics-prod"],
  blog: ["blog-local"],
  ungrouped: ["local-postgres", "local-redis"],
};
