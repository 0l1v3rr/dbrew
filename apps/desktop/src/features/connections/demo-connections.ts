import {
  DatabaseIcon,
  FolderIcon,
  HashIcon,
  KeyRoundIcon,
  TableIcon,
  TypeIcon,
} from "lucide-react";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";
import type { Connection, ConnectionLayout, Project } from "@/features/connections/types.ts";
import { demoSchema } from "@/features/gallery/demo-schema.ts";

function table(name: string, columns: [name: string, type: string][]): TreeNode {
  return {
    id: name,
    label: name,
    icon: TableIcon,
    children: columns.map(([column, type], index) => ({
      id: `${name}.${column}`,
      label: column,
      detail: type,
      icon: index === 0 ? KeyRoundIcon : type.startsWith("int") ? HashIcon : TypeIcon,
    })),
  };
}

const analyticsSchema: TreeNode[] = [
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

const blogSchema: TreeNode[] = [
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

const cacheKeys: TreeNode[] = [
  {
    id: "db0",
    label: "db0",
    icon: DatabaseIcon,
    children: [
      {
        id: "db0.session",
        label: "session:*",
        icon: FolderIcon,
        children: [
          { id: "db0.session.1", label: "session:7f3a", detail: "hash", icon: KeyRoundIcon },
          { id: "db0.session.2", label: "session:91bc", detail: "hash", icon: KeyRoundIcon },
        ],
      },
      { id: "db0.rate", label: "rate_limit:api", detail: "string", icon: KeyRoundIcon },
    ],
  },
];

export const demoProjects: Project[] = [
  { id: "shop", name: "Shop", url: "https://shop.example.com" },
  { id: "analytics", name: "Analytics" },
  { id: "blog", name: "Blog", url: "https://blog.example.com" },
];

export const demoConnections: Connection[] = [
  {
    id: "shop-dev",
    engine: "postgres",
    host: "localhost:5432",
    database: "shop",
    environment: { kind: "development", label: "dev" },
    schema: demoSchema,
  },
  {
    id: "shop-test",
    engine: "postgres",
    host: "test-db.internal:5432",
    database: "shop",
    environment: { kind: "testing", label: "test" },
    schema: demoSchema,
  },
  {
    id: "shop-prod",
    name: "Shop Production",
    engine: "postgres",
    host: "db.shop.internal:5432",
    database: "shop",
    environment: { kind: "production", label: "prod" },
    schema: demoSchema,
  },
  {
    id: "shop-cache",
    name: "Sessions",
    engine: "redis",
    host: "cache.shop.internal:6379",
    database: "0",
    environment: { kind: "production", label: "prod" },
    schema: cacheKeys,
  },
  {
    id: "analytics-staging",
    engine: "mysql",
    host: "staging.analytics.internal:3306",
    database: "analytics",
    environment: { kind: "testing", label: "staging" },
    schema: analyticsSchema,
  },
  {
    id: "analytics-prod",
    engine: "mysql",
    host: "analytics.internal:3306",
    database: "analytics",
    environment: { kind: "production", label: "prod" },
    schema: analyticsSchema,
  },
  {
    id: "blog-local",
    engine: "sqlite",
    host: "~/Projects/blog/blog.sqlite",
    database: "blog",
    schema: blogSchema,
  },
  {
    id: "local-postgres",
    name: "Local Postgres",
    engine: "postgres",
    host: "localhost:5432",
    database: "postgres",
    schema: demoSchema,
  },
  {
    id: "local-redis",
    name: "Local Redis",
    engine: "redis",
    host: "localhost:6379",
    database: "0",
    environment: { kind: "development", label: "dev" },
    schema: cacheKeys,
  },
];

export const demoLayout: ConnectionLayout = {
  shop: ["shop-dev", "shop-test", "shop-prod", "shop-cache"],
  analytics: ["analytics-staging", "analytics-prod"],
  blog: ["blog-local"],
  ungrouped: ["local-postgres", "local-redis"],
};
