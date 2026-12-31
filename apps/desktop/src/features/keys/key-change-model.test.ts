import { describe, expect, it } from "vitest";
import {
  emptyPendingChanges,
  type PendingChanges,
  pendingChangesReducer,
} from "@/components/data-grid/pending-changes.ts";
import type { KeyRows } from "@/features/keys/api.ts";
import { entriesChange, newEntry, toKeyName, toSeconds } from "@/features/keys/key-change-model.ts";

const hash: KeyRows = {
  type: "rows",
  columns: [
    { name: "Field", dataType: "string", kind: "text" },
    { name: "Value", dataType: "string", kind: "text" },
    { name: "TTL", dataType: "seconds", kind: "number" },
  ],
  rows: [
    ["name", "Ada", null],
    ["token", "abc", "600"],
  ],
  total: 2,
  cursor: null,
};

function edit(rowKey: string, columnId: string, value: string | null): PendingChanges {
  return pendingChangesReducer(emptyPendingChanges, {
    type: "edit",
    edits: [{ rowKey, columnId, value, original: "before" }],
  });
}

describe("entriesChange", () => {
  it("says what an entry was and what it becomes, without its TTL", () => {
    expect(entriesChange("k", hash, edit("token", "1", "def"))).toEqual({
      kind: "setEntries",
      key: "k",
      changes: [{ kind: "update", from: ["token", "abc"], to: ["token", "def"] }],
    });
  });

  it("adds and deletes entries, and writes NULL as an empty text", () => {
    const added = newEntry(hash);
    const inserted = pendingChangesReducer(edit("name", "1", null), {
      type: "insert",
      rows: [{ ...added, values: { ...added.values, "0": "new" } }],
    });
    const changes = pendingChangesReducer(inserted, { type: "delete", rowKeys: ["token"] });

    expect(entriesChange("k", hash, changes)).toMatchObject({
      changes: [
        { kind: "update", from: ["name", "Ada"], to: ["name", ""] },
        { kind: "insert", values: ["new", ""] },
        { kind: "delete", from: ["token", "abc"] },
      ],
    });
  });

  it("gives nothing without changes, or for an entry that is gone", () => {
    expect(entriesChange("k", hash, emptyPendingChanges)).toBeNull();
    expect(entriesChange("k", hash, edit("gone", "1", "x"))).toBeNull();
  });
});

describe("toKeyName", () => {
  it.each([
    ["shop:cart", "shop:cart"],
    ["key:\\x00\\xff", "key:\\x00\\xff"],
    ["C:\\\\temp", "C:\\\\temp"],
    ["C:\\temp", "C:\\\\temp"],
  ])("writes %s as %s", (typed, name) => {
    expect(toKeyName(typed)).toBe(name);
  });
});

describe("toSeconds", () => {
  it.each([
    ["", "60", null],
    [" 5 ", "60", 300],
    ["2", "86400", 172_800],
    ["0", "1", undefined],
    ["1.5", "1", undefined],
    ["-1", "1", undefined],
    ["999999999", "86400", undefined],
  ])("%j times %s is %s", (amount, unit, seconds) => {
    expect(toSeconds({ amount, unit })).toBe(seconds);
  });
});
