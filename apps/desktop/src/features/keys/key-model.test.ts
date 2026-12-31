import { describe, expect, it } from "vitest";
import type { KeyEntry, KeyRows, KeyValue } from "@/features/keys/api.ts";
import {
  formatTimeLeft,
  isJson,
  type KeyNode,
  mergeKeys,
  mergeRows,
  toEntryGrid,
  toKeyTree,
} from "@/features/keys/key-model.ts";

function entries(...names: string[]): KeyEntry[] {
  return names.map((name) => ({ name, kind: "string" }));
}

/** The label of a key, or a list with the label of a group and what is in it. */
type Outline = string | Outline[];

function outline(nodes: readonly KeyNode[]): Outline[] {
  return nodes.map((node) =>
    node.children ? [node.label, ...outline(node.children)] : node.label,
  );
}

function tree(...names: string[]): Outline[] {
  return outline(toKeyTree(entries(...names)));
}

const columns: KeyRows["columns"] = [
  { name: "Field", dataType: "string", kind: "text" },
  { name: "TTL", dataType: "seconds", kind: "number" },
];

function hash(rows: (string | null)[][], cursor: string | null): KeyValue {
  return {
    kind: "hash",
    typeName: "hash",
    ttlMs: null,
    sizeBytes: 100,
    content: {
      type: "rows",
      columns,
      rows,
      total: 3,
      cursor,
    },
  };
}

describe("toKeyTree", () => {
  it("groups keys by the parts of their names, groups first and numbers in order", () => {
    expect(tree("shop:zeta", "shop:stock:10", "shop:stock:9", "other")).toEqual([
      ["shop", ["stock", "9", "10"], "zeta"],
      "other",
    ]);
  });

  it("shows a group of one key as that key", () => {
    expect(tree("shop:feature:checkout", "shop:tags")).toEqual([
      ["shop", "feature:checkout", "tags"],
    ]);
  });

  it("makes one group of groups that have nothing else in them", () => {
    expect(tree("a:b:c:1", "a:b:c:2")).toEqual([["a:b:c", "1", "2"]]);
  });

  it("keeps a key apart from the group with the same name", () => {
    const nodes = toKeyTree(entries("cart", "cart:1", "cart:2"));

    expect(outline(nodes)).toEqual([["cart", "1", "2"], "cart"]);
    expect(new Set(nodes.map((node) => node.id)).size).toBe(2);
  });

  it("keeps empty parts of a name", () => {
    expect(tree("shop::1", "shop::2", "shop:end:", "shop:", ":start", "")).toEqual([
      ["shop", ['""', "1", "2"], '""', "end:"],
      ":start",
      '""',
    ]);
  });

  it("opens the key by its whole name and counts the keys of a group", () => {
    const [group] = toKeyTree(entries("shop:stock:1", "shop:stock:2"));

    expect(group).toMatchObject({ detail: "2", prefix: "shop:stock:" });
    expect(group?.children?.[0]).toMatchObject({ key: { name: "shop:stock:1" } });
  });
});

describe("pages", () => {
  it("adds only the keys that are not there yet", () => {
    const all = { keys: entries("a", "b"), cursor: "7" };

    expect(mergeKeys(all, { keys: entries("b", "c"), cursor: null })).toEqual({
      keys: entries("a", "b", "c"),
      cursor: null,
    });
  });

  it("adds only the rows that are not there yet", () => {
    const merged = mergeRows(
      hash(
        [
          ["a", null],
          ["b", null],
        ],
        "7",
      ),
      hash(
        [
          ["b", null],
          ["c", null],
        ],
        null,
      ),
    );

    expect(merged.content).toMatchObject({
      rows: [
        ["a", null],
        ["b", null],
        ["c", null],
      ],
      cursor: null,
    });
  });
});

describe("toEntryGrid", () => {
  const content = (rows: (string | null)[][]): KeyRows => ({
    type: "rows",
    columns,
    rows,
    total: rows.length,
    cursor: null,
  });

  it("names the entries by their first cell and leaves out a column without a value", () => {
    const grid = toEntryGrid("hash", content([["a", null]]));

    expect(grid.columns.map((column) => column.title)).toEqual(["Field"]);
    expect(grid.rows.map((row) => row.key)).toEqual(["a"]);
    expect(
      toEntryGrid(
        "hash",
        content([
          ["a", null],
          ["b", "5"],
        ]),
      ).columns,
    ).toHaveLength(2);
  });

  it("does not let the place of a list entry be edited", () => {
    const readOnly = (kind: "list" | "hash"): (boolean | undefined)[] =>
      toEntryGrid(kind, content([["0", "5"]])).columns.map((column) => column.readOnly);

    expect(readOnly("list")).toEqual([true, false]);
    expect(readOnly("hash")).toEqual([false, false]);
  });
});

describe("formatTimeLeft", () => {
  it.each([
    [0, "0s"],
    [1, "1s"],
    [95_000, "1m 35s"],
    [3_600_000, "1h 0m"],
    [187_200_000, "2d 4h"],
  ])("shows %d ms as %s", (milliseconds, text) => {
    expect(formatTimeLeft(milliseconds)).toBe(text);
  });
});

describe("isJson", () => {
  it.each([
    ['{"a": 1}', true],
    [" [1, 2]", true],
    ["42", false],
    ["{not json}", false],
    ["", false],
  ])("%j is %s", (text, expected) => {
    expect(isJson(text)).toBe(expected);
  });
});
