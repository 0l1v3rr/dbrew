import { describe, expect, it } from "vitest";
import {
  applyPendingChanges,
  arrangeRows,
  countPendingChanges,
  emptyPendingChanges,
  listPendingChanges,
  pendingChangesReducer,
  resolveCellValue,
  type PendingChangesAction,
} from "@/components/data-grid/pending-changes.ts";
import type { DataRow } from "@/components/data-grid/types.ts";

function row(key: string, name: string | null = "Ada"): DataRow {
  return { key, values: { id: key, name } };
}

function reduce(...actions: PendingChangesAction[]): ReturnType<typeof pendingChangesReducer> {
  return actions.reduce(pendingChangesReducer, emptyPendingChanges);
}

describe("pendingChangesReducer", () => {
  it("shows the edited value instead of the original", () => {
    const changes = reduce({
      type: "edit",
      edits: [{ rowKey: "1", columnId: "name", value: "Grace", original: "Ada" }],
    });

    expect(resolveCellValue(changes, row("1"), "name")).toBe("Grace");
  });

  it("drops an edit when the value is set back to the original", () => {
    const changes = reduce(
      { type: "edit", edits: [{ rowKey: "1", columnId: "name", value: "Grace", original: "Ada" }] },
      { type: "edit", edits: [{ rowKey: "1", columnId: "name", value: "Ada", original: "Ada" }] },
    );

    expect(countPendingChanges(changes)).toBe(0);
  });

  it("keeps NULL as an edited value", () => {
    const changes = reduce({
      type: "edit",
      edits: [{ rowKey: "1", columnId: "name", value: null, original: "Ada" }],
    });

    expect(resolveCellValue(changes, row("1"), "name")).toBeNull();
  });

  it("writes edits of an inserted row into the row itself", () => {
    const changes = reduce(
      { type: "insert", rows: [row("new", null)] },
      { type: "edit", edits: [{ rowKey: "new", columnId: "name", value: "Ken", original: null }] },
    );

    expect(listPendingChanges(changes)).toEqual([
      { kind: "insert", row: { key: "new", values: { id: "new", name: "Ken" } } },
    ]);
  });

  it("removes an inserted row instead of marking it deleted", () => {
    const changes = reduce(
      { type: "insert", rows: [row("new")] },
      { type: "delete", rowKeys: ["new"] },
    );

    expect(countPendingChanges(changes)).toBe(0);
  });

  it("ignores edits on deleted rows", () => {
    const changes = reduce(
      { type: "delete", rowKeys: ["1"] },
      { type: "edit", edits: [{ rowKey: "1", columnId: "name", value: "Grace", original: "Ada" }] },
    );

    expect(listPendingChanges(changes)).toEqual([{ kind: "delete", rowKey: "1" }]);
  });

  it("restores a deleted row", () => {
    const changes = reduce({ type: "delete", rowKeys: ["1"] }, { type: "restore", rowKeys: ["1"] });

    expect(countPendingChanges(changes)).toBe(0);
  });

  it("counts one change per updated row, insert and delete", () => {
    const changes = reduce(
      {
        type: "edit",
        edits: [
          { rowKey: "1", columnId: "name", value: "Grace", original: "Ada" },
          { rowKey: "1", columnId: "id", value: "9", original: "1" },
        ],
      },
      { type: "insert", rows: [row("new")] },
      { type: "delete", rowKeys: ["2"] },
    );

    expect(countPendingChanges(changes)).toBe(3);
  });

  it("forgets every change of a row", () => {
    const changes = reduce(
      { type: "edit", edits: [{ rowKey: "1", columnId: "name", value: "Grace", original: "Ada" }] },
      { type: "insert", rows: [row("new")] },
      { type: "delete", rowKeys: ["2"] },
      { type: "forget", rowKeys: ["1", "new", "2"] },
    );

    expect(countPendingChanges(changes)).toBe(0);
  });

  it("clears everything on discard", () => {
    const changes = reduce({ type: "delete", rowKeys: ["1"] }, { type: "discard" });

    expect(changes).toBe(emptyPendingChanges);
  });
});

describe("applyPendingChanges", () => {
  it("returns the rows as they look after saving", () => {
    const changes = reduce(
      { type: "edit", edits: [{ rowKey: "1", columnId: "name", value: "Grace", original: "Ada" }] },
      { type: "delete", rowKeys: ["2"] },
      { type: "insert", rows: [row("3", "Ken")] },
    );

    expect(applyPendingChanges([row("1"), row("2")], changes)).toEqual([
      { key: "1", values: { id: "1", name: "Grace" } },
      { key: "3", values: { id: "3", name: "Ken" } },
    ]);
  });
});

describe("arrangeRows", () => {
  const keys = (rows: readonly DataRow[]): string[] => rows.map((entry) => entry.key);

  it("puts a new row without an anchor at the end", () => {
    expect(keys(arrangeRows([row("1"), row("2")], [row("new")]))).toEqual(["1", "2", "new"]);
  });

  it("puts a new row right below its anchor", () => {
    const inserted = [{ ...row("copy"), after: "1" }];

    expect(keys(arrangeRows([row("1"), row("2")], inserted))).toEqual(["1", "copy", "2"]);
  });

  it("keeps a chain of copies in order", () => {
    const inserted = [
      { ...row("a"), after: "2" },
      { ...row("b"), after: "a" },
    ];

    expect(keys(arrangeRows([row("1"), row("2"), row("3")], inserted))).toEqual([
      "1",
      "2",
      "a",
      "b",
      "3",
    ]);
  });

  it("moves a new row to the end when its anchor is no longer loaded", () => {
    const inserted = [{ ...row("copy"), after: "gone" }];

    expect(keys(arrangeRows([row("1")], inserted))).toEqual(["1", "copy"]);
  });
});
