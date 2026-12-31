import { FolderIcon } from "lucide-react";
import type { TreeNode } from "@/components/tree-view/flatten-tree.ts";
import type { KeyEntry, KeyKind, KeyPage, KeyRows, KeyValue } from "@/features/keys/api.ts";
import { keyKinds } from "@/features/keys/key-kinds.ts";
import { type ResultGrid, toResultGrid } from "@/features/query/query-result.ts";

export type KeyNode = Omit<TreeNode, "children"> & {
  /** What the names of a group start with, or the name of the key. */
  prefix: string;
  /** The key it opens; a group has none. */
  key?: KeyEntry;
  children?: KeyNode[];
};

type Group = {
  /** What its names start with, with the separator at the end. */
  prefix: string;
  groups: Map<string, Group>;
  keys: KeyEntry[];
  count: number;
};

const separator = ":";
const collator = new Intl.Collator("en", { numeric: true });

export function keyNodeId(name: string): string {
  return `key:${name}`;
}

function newGroup(prefix: string): Group {
  return { prefix, groups: new Map(), keys: [], count: 0 };
}

function add(root: Group, key: KeyEntry): void {
  let group = root;
  group.count += 1;
  let start = 0;
  for (;;) {
    const end = key.name.indexOf(separator, start);
    if (end === -1) {
      group.keys.push(key);
      return;
    }
    const segment = key.name.slice(start, end);
    let next = group.groups.get(segment);
    if (!next) {
      next = newGroup(key.name.slice(0, end + 1));
      group.groups.set(segment, next);
    }
    next.count += 1;
    group = next;
    start = end + 1;
  }
}

function onlyKey(group: Group): KeyEntry | undefined {
  let current: Group | undefined = group;
  while (current && current.keys.length === 0) {
    current = current.groups.values().next().value;
  }
  return current?.keys[0];
}

function byLabel(left: KeyNode, right: KeyNode): number {
  return collator.compare(left.label, right.label);
}

function label(text: string): string {
  return text === "" ? '""' : text;
}

function keyNode(key: KeyEntry, parent: string): KeyNode {
  const kind = keyKinds[key.kind];
  return {
    id: keyNodeId(key.name),
    label: label(key.name.slice(parent.length)),
    icon: kind.icon,
    detail: kind.label.toLowerCase(),
    prefix: key.name,
    key,
  };
}

function groupNode(group: Group, parent: string): KeyNode {
  let inner = group;
  while (inner.keys.length === 0 && inner.groups.size === 1) {
    const [only] = inner.groups.values();
    if (!only) {
      break;
    }
    inner = only;
  }
  return {
    id: `group:${inner.prefix}`,
    label: label(inner.prefix.slice(parent.length, -separator.length)),
    icon: FolderIcon,
    detail: inner.count.toLocaleString("en-US"),
    prefix: inner.prefix,
    children: childNodes(inner),
  };
}

function childNodes(group: Group): KeyNode[] {
  const groups: KeyNode[] = [];
  const keys = group.keys.map((key) => keyNode(key, group.prefix));
  for (const child of group.groups.values()) {
    const single = child.count === 1 ? onlyKey(child) : undefined;
    if (single) {
      keys.push(keyNode(single, group.prefix));
    } else {
      groups.push(groupNode(child, group.prefix));
    }
  }
  return [...groups.sort(byLabel), ...keys.sort(byLabel)];
}

/**
 * The keys grouped by the parts of their names. A group of one key is just that key, and groups
 * with nothing but one group in them are one group: `a:b:c`.
 */
export function toKeyTree(keys: readonly KeyEntry[]): KeyNode[] {
  const root = newGroup("");
  for (const key of keys) {
    add(root, key);
  }
  return childNodes(root);
}

/** The next page after the ones that are there. A scan may give a key twice. */
export function mergeKeys(all: KeyPage, page: KeyPage): KeyPage {
  const known = new Set(all.keys.map((key) => key.name));
  return {
    keys: [...all.keys, ...page.keys.filter((key) => !known.has(key.name))],
    cursor: page.cursor,
  };
}

/** The next page of a collection after the rows that are there, told apart by their first cell. */
export function mergeRows(all: KeyValue, page: KeyValue): KeyValue {
  if (all.content.type !== "rows" || page.content.type !== "rows") {
    return page;
  }
  const known = new Set(all.content.rows.map(([first]) => first));
  const added = page.content.rows.filter(([first]) => !known.has(first));
  return { ...page, content: { ...page.content, rows: [...all.content.rows, ...added] } };
}

export function rowsCursor(value: KeyValue): string | null {
  return value.content.type === "rows" ? value.content.cursor : null;
}

const units: [string, number][] = [
  ["d", 86_400],
  ["h", 3600],
  ["m", 60],
  ["s", 1],
];

/** The time left in its two largest units: "2d 4h", "1m 35s". */
export function formatTimeLeft(milliseconds: number): string {
  let rest = Math.ceil(milliseconds / 1000);
  const first = units.findIndex(([, seconds]) => rest >= seconds);
  if (first === -1) {
    return "0s";
  }
  return units
    .slice(first, first + 2)
    .map(([unit, seconds]) => {
      const amount = Math.floor(rest / seconds);
      rest %= seconds;
      return `${String(amount)}${unit}`;
    })
    .join(" ");
}

/** The text is a JSON object or array, not only a number or a word that would be valid JSON. */
export function isJson(text: string): boolean {
  if (!/^\s*[{[]/.test(text)) {
    return false;
  }
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** The values are what matters, and there are never more than three columns. */
const valueWidth = 480;

/**
 * The entries of a collection for the grid, each named by its first cell. A column without any
 * value is left out: most hashes have no field with a TTL.
 */
export function toEntryGrid(kind: KeyKind, content: KeyRows): ResultGrid {
  const grid = toResultGrid(content);
  const rows = grid.rows.map((row) => ({ ...row, key: row.values["0"] ?? row.key }));
  return {
    columns: grid.columns
      .filter(({ id }) => rows.length === 0 || rows.some((row) => row.values[id] != null))
      .map((column) => ({
        ...column,
        width: column.id === "1" && column.type !== "number" ? valueWidth : undefined,
        readOnly: column.id === "2" || (kind === "list" && column.id === "0"),
      })),
    rows,
  };
}
