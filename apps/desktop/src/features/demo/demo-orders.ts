import type {
  CellValue,
  DataGridColumn,
  DataRow,
  SortState,
} from "@/components/data-grid/types.ts";

export const orderColumns: readonly DataGridColumn[] = [
  { id: "id", title: "id", type: "uuid", primaryKey: true, width: 300 },
  { id: "customer", title: "customer", type: "text", width: 170 },
  { id: "email", title: "email", type: "text", width: 240 },
  { id: "status", title: "status", type: "text", width: 110 },
  { id: "total", title: "total", type: "number", width: 110 },
  { id: "paid", title: "paid", type: "boolean", width: 76 },
  { id: "metadata", title: "metadata", type: "json", width: 280 },
  { id: "created_at", title: "created_at", type: "datetime", width: 210 },
  { id: "notes", title: "notes", type: "text", width: 260 },
];

const firstNames = ["Ada", "Linus", "Grace", "Ken", "Margaret", "Dennis", "Barbara", "Edsger"];
const lastNames = ["Lovelace", "Torvalds", "Hopper", "Thompson", "Hamilton", "Ritchie", "Liskov"];
export const statuses = ["pending", "paid", "shipped", "delivered", "refunded", "cancelled"];
const sources = ["web", "ios", "android", "pos"];
const notes = [
  "Leave at the front desk",
  "Gift wrap, no invoice in the box",
  "Customer asked for a call before delivery",
  "Fragile",
];

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, items: readonly T[], fallback: T): T {
  return items[Math.floor(random() * items.length)] ?? fallback;
}

function hex(random: () => number, length: number): string {
  let out = "";
  for (let index = 0; index < length; index++) {
    out += Math.floor(random() * 16).toString(16);
  }
  return out;
}

function uuid(random: () => number): string {
  return `${hex(random, 8)}-${hex(random, 4)}-4${hex(random, 3)}-a${hex(random, 3)}-${hex(random, 12)}`;
}

function timestamp(random: () => number): string {
  const start = Date.UTC(2026, 0, 1);
  const date = new Date(start + Math.floor(random() * 340 * 24 * 3600) * 1000);
  return `${date.toISOString().slice(0, 19).replace("T", " ")}+00`;
}

export function generateOrders(count: number, seed: number): DataRow[] {
  const random = createRandom(seed);

  return Array.from({ length: count }, () => {
    const first = pick(random, firstNames, "Ada");
    const last = pick(random, lastNames, "Lovelace");
    const status = pick(random, statuses, "pending");
    const id = uuid(random);
    const coupon = random() < 0.3 ? `SAVE${String(Math.floor(random() * 30) + 5)}` : null;

    return {
      key: id,
      values: {
        id,
        customer: `${first} ${last}`,
        email: `${first}.${last}@example.com`.toLowerCase(),
        status,
        total: (Math.round(random() * 50_000) / 100).toFixed(2),
        paid: String(status === "pending" ? false : random() < 0.95),
        metadata: JSON.stringify({
          source: pick(random, sources, "web"),
          items: Math.floor(random() * 6) + 1,
          coupon,
        }),
        created_at: timestamp(random),
        notes: random() < 0.75 ? null : pick(random, notes, "Fragile"),
      },
    };
  });
}

export function filterRows(rows: readonly DataRow[], query: string): readonly DataRow[] {
  const needle = query.trim().toLowerCase();

  if (needle === "") {
    return rows;
  }

  return rows.filter((row) =>
    Object.values(row.values).some((value) => value?.toLowerCase().includes(needle)),
  );
}

function compareValues(a: CellValue, b: CellValue, numeric: boolean): number {
  if (a === b) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return -1;
  }
  if (numeric) {
    return Number(a) - Number(b);
  }
  return a < b ? -1 : 1;
}

export function sortRows(
  rows: readonly DataRow[],
  sort: SortState,
  columns: readonly DataGridColumn[] = orderColumns,
): readonly DataRow[] {
  if (sort.length === 0) {
    return rows;
  }

  const numeric = new Set(
    columns.filter((column) => column.type === "number").map((column) => column.id),
  );

  return [...rows].sort((a, b) => {
    for (const { columnId, direction } of sort) {
      const order = compareValues(
        a.values[columnId] ?? null,
        b.values[columnId] ?? null,
        numeric.has(columnId),
      );
      if (order !== 0) {
        return direction === "asc" ? order : -order;
      }
    }
    return 0;
  });
}
