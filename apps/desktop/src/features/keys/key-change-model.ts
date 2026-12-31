import type { PendingChanges } from "@/components/data-grid/pending-changes.ts";
import { listPendingChanges } from "@/components/data-grid/pending-changes.ts";
import type { InsertedRow } from "@/components/data-grid/types.ts";
import type { EntryChange, KeyChange, KeyKind, KeyRows } from "@/features/keys/api.ts";

/** The cells that make an entry: the third column of a hash, its TTL, is only shown. */
function entryWidth(content: KeyRows): number {
  return Math.min(content.columns.length, 2);
}

/** Null when there is nothing to change. */
export function entriesChange(
  key: string,
  content: KeyRows,
  changes: PendingChanges,
): KeyChange | null {
  const width = entryWidth(content);
  const rows = new Map(content.rows.map((row) => [row[0], row]));
  const seen = (rowKey: string): string[] | null =>
    rows
      .get(rowKey)
      ?.slice(0, width)
      .map((cell) => cell ?? "") ?? null;

  const entries = listPendingChanges(changes).flatMap((change): EntryChange[] => {
    if (change.kind === "insert") {
      const cells = Array.from({ length: width }, (_, index) => change.row.values[String(index)]);
      return [{ kind: "insert", values: cells.map((cell) => cell ?? "") }];
    }
    const from = seen(change.rowKey);
    if (from === null) {
      return [];
    }
    if (change.kind === "delete") {
      return [{ kind: "delete", from }];
    }
    const to = from.map((cell, index) =>
      Object.hasOwn(change.values, String(index)) ? (change.values[String(index)] ?? "") : cell,
    );
    return [{ kind: "update", from, to }];
  });
  return entries.length === 0 ? null : { kind: "setEntries", key, changes: entries };
}

export function newEntry(content: KeyRows): InsertedRow {
  return {
    key: `new-${crypto.randomUUID()}`,
    values: Object.fromEntries(
      content.columns.map((_, index) => [String(index), index < entryWidth(content) ? "" : null]),
    ),
  };
}

/** A name as the driver writes it: a backslash that starts no escape is one of the name. */
export function toKeyName(typed: string): string {
  return /^(?:[^\\]|\\\\|\\x[\da-f]{2})*$/i.test(typed) ? typed : typed.replaceAll("\\", "\\\\");
}

export const expiryUnits = [
  { label: "Seconds", value: "1" },
  { label: "Minutes", value: "60" },
  { label: "Hours", value: "3600" },
  { label: "Days", value: "86400" },
];

export type Expiry = { amount: string; unit: string };

export const noExpiry: Expiry = { amount: "", unit: "60" };

const maxSeconds = 4_294_967_295;

/** Null for never, undefined when the amount is not a whole number that fits. */
export function toSeconds({ amount, unit }: Expiry): number | null | undefined {
  const text = amount.trim();
  if (text === "") {
    return null;
  }
  const seconds = Number(text) * Number(unit);
  return /^\d+$/.test(text) && seconds > 0 && seconds <= maxSeconds ? seconds : undefined;
}

export type NewKeyKind = Exclude<KeyKind, "stream" | "other">;

/** The fields of the first entry of a new key. */
export const newKeyFields: Record<NewKeyKind, string[]> = {
  string: ["Value"],
  json: ["Document"],
  hash: ["Field", "Value"],
  list: ["Value"],
  set: ["Member"],
  sortedSet: ["Member", "Score"],
};

/** What a change did, for the toast after it. */
export function describeKeyChange(change: KeyChange): string {
  switch (change.kind) {
    case "create":
      return `Created ${change.key}`;
    case "rename":
      return `Renamed ${change.key} to ${change.to}`;
    case "delete":
      return `Deleted ${change.key}`;
    case "expire":
      return change.seconds == null ? `${change.key} no longer expires` : "Expiry Set";
    case "setText":
    case "setEntries":
      return "Changes Saved";
  }
}
