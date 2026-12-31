import type {
  KeyChange,
  KeyContent,
  KeyEntry,
  KeyKind,
  KeyPage,
  KeyValue,
} from "@/features/keys/api.ts";

type DemoKey = {
  kind: KeyKind;
  typeName?: string;
  ttlMs?: number;
  content: KeyContent;
};

const keysPerPage = 1000;
const rowsPerPage = 500;

function text(value: string): KeyContent {
  return { type: "text", text: value, length: value.length, truncated: false, binary: false };
}

function rows(columns: [string, "text" | "number" | "json"][], values: string[][]): KeyContent {
  return {
    type: "rows",
    columns: columns.map(([name, kind]) => ({ name, dataType: "string", kind })),
    rows: values,
    total: values.length,
    cursor: null,
  };
}

const keys = new Map<string, DemoKey>([
  [
    "shop:json:product:1",
    {
      kind: "json",
      content: text(
        '{\n  "sku": "SKU-0001",\n  "price": 4.75,\n  "tags": [\n    "sale"\n  ],\n  "stock": {\n    "BUD": 3,\n    "BER": 0\n  },\n  "discontinued": null\n}',
      ),
    },
  ],
  [
    "shop:customer:1",
    {
      kind: "hash",
      content: {
        type: "rows",
        columns: [
          { name: "Field", dataType: "string", kind: "text" },
          { name: "Value", dataType: "string", kind: "text" },
          { name: "TTL", dataType: "seconds", kind: "number" },
        ],
        rows: [
          ["email", "customer1@example.com", null],
          ["name", "Customer 1", null],
          ["country", "HU", null],
        ],
        total: 3,
        cursor: null,
      },
    },
  ],
  [
    "shop:events",
    {
      kind: "stream",
      content: rows(
        [
          ["ID", "text"],
          ["Fields", "json"],
        ],
        [
          ["1767225602000-0", '{"type": "order.shipped", "order_id": "1", "carrier": "DHL"}'],
          ["1767225601000-0", '{"type": "order.paid", "order_id": "1"}'],
          ["1767225600000-0", '{"type": "order.placed", "order_id": "1"}'],
        ],
      ),
    },
  ],
  [
    "shop:leaderboard",
    {
      kind: "sortedSet",
      content: rows(
        [
          ["Member", "text"],
          ["Score", "number"],
        ],
        Array.from({ length: 1200 }, (_, index) => [
          `player:${String(index + 1)}`,
          String((index + 1) * 1.5),
        ]),
      ),
    },
  ],
  [
    "shop:cart:1",
    {
      kind: "list",
      content: rows(
        [
          ["Index", "number"],
          ["Value", "text"],
        ],
        [
          ["0", "SKU-0002"],
          ["1", "SKU-0011"],
        ],
      ),
    },
  ],
  [
    "shop:tags",
    {
      kind: "set",
      content: rows([["Member", "text"]], [["sale"], ["new"], ["featured"], ["clearance"]]),
    },
  ],
  ["shop:session:7f3a", { kind: "string", ttlMs: 95_000, content: text("customer:1") }],
  ["shop:session:91bc", { kind: "string", ttlMs: 86_400_000, content: text("customer:2") }],
  ["shop:feature:new-checkout", { kind: "string", content: text("on") }],
  ["shop:string:large", { kind: "string", content: text("Large value. ".repeat(80_000)) }],
  ["shop:a:b:c:d:e:f:g:deep", { kind: "string", content: text("deep") }],
  ["shop::empty-segment", { kind: "string", content: text("empty-segment") }],
  ["shop:trailing-colon:", { kind: "string", content: text("trailing") }],
  ["shop:binary-key:\\x00\\xff", { kind: "string", content: text("\\x00\\xff\\xfe") }],
  [
    "shop:timeseries:cpu",
    { kind: "other", typeName: "TSDB-TYPE", content: { type: "unsupported" } },
  ],
  ["rate_limit:api", { kind: "string", ttlMs: 42_000, content: text("17") }],
  ...Array.from({ length: 10_000 }, (_, index): [string, DemoKey] => [
    `shop:stock:${String(index + 1)}`,
    { kind: "string", content: text(String((index + 1) % 97)) },
  ]),
]);

export const demoKeyCount = keys.size;

function matcher(filter: string): (name: string) => boolean {
  if (!/[*?]/.test(filter)) {
    return (name) => name.includes(filter);
  }
  const pattern = filter
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replaceAll("*", ".*")
    .replaceAll("?", ".");
  const expression = new RegExp(`^${pattern}$`, "s");
  return (name) => expression.test(name);
}

export function demoKeys(filter: string, kind: KeyKind | null, cursor: string | null): KeyPage {
  const matches = matcher(filter);
  const found: KeyEntry[] = [...keys]
    .filter(([name, key]) => matches(name) && (kind === null || key.kind === kind))
    .map(([name, key]) => ({ name, kind: key.kind }));
  const start = Number(cursor ?? 0);
  const end = start + keysPerPage;
  return { keys: found.slice(start, end), cursor: end < found.length ? String(end) : null };
}

export function demoKey(name: string, cursor: string | null): KeyValue {
  const key = keys.get(name);
  if (!key) {
    throw new Error(`there is no key ${name}: it may have expired`);
  }
  const { content } = key;
  const start = Number(cursor ?? 0);
  const end = start + rowsPerPage;
  return {
    kind: key.kind,
    typeName: key.typeName ?? key.kind,
    ttlMs: key.ttlMs ?? null,
    sizeBytes: 64 + name.length + (content.type === "text" ? content.text.length : 2048),
    content:
      content.type === "rows"
        ? {
            ...content,
            rows: content.rows.slice(start, end),
            cursor: end < content.rows.length ? String(end) : null,
          }
        : content,
  };
}

/** Something like what the driver writes, for the browser build. */
export function demoCommands(change: KeyChange): string {
  switch (change.kind) {
    case "create":
      return `SET ${change.key} ${JSON.stringify(change.values.join(" "))}`;
    case "setText":
      return `SET ${change.key} ${JSON.stringify(change.to)} KEEPTTL`;
    case "setEntries":
      return change.changes
        .map((entry) =>
          entry.kind === "delete"
            ? `HDEL ${change.key} ${entry.from[0] ?? ""}`
            : `HSET ${change.key} ${(entry.kind === "insert" ? entry.values : entry.to).join(" ")}`,
        )
        .join("\n");
    case "rename":
      return `RENAMENX ${change.key} ${change.to}`;
    case "expire":
      return change.seconds == null
        ? `PERSIST ${change.key}`
        : `EXPIRE ${change.key} ${String(change.seconds)}`;
    case "delete":
      return `UNLINK ${change.key}`;
  }
}
