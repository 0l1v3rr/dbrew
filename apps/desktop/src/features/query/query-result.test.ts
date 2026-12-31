import { describe, expect, it } from "vitest";
import type { QueryResult } from "@/bindings.gen.ts";
import { describeResult, resultText, toResultGrid } from "@/features/query/query-result.ts";

function result(changes: Partial<QueryResult>): QueryResult {
  return { columns: [], rows: [], truncated: false, rowsAffected: 0, ...changes };
}

const id = { name: "id", dataType: "bigint", kind: "number" } as const;

describe("resultText", () => {
  it("gives a single reply of several lines, and nothing a grid can show", () => {
    expect(resultText(result({ columns: [id], rows: [["a\nb"]] }))).toBe("a\nb");
    expect(resultText(result({ columns: [id], rows: [["a"]] }))).toBeNull();
    expect(resultText(result({ columns: [id], rows: [["a\nb"], ["c"]] }))).toBeNull();
    expect(resultText(result({ columns: [id], rows: [[null]] }))).toBeNull();
    expect(resultText(result({}))).toBeNull();
  });
});

describe("toResultGrid", () => {
  it("keeps two columns with the same name apart", () => {
    const grid = toResultGrid(result({ columns: [id, id], rows: [["1", "2"]] }));

    expect(grid).toEqual({
      columns: [
        { id: "0", title: "id", type: "number" },
        { id: "1", title: "id", type: "number" },
      ],
      rows: [{ key: "0", values: { "0": "1", "1": "2" } }],
    });
  });

  it("shows a uuid column as one", () => {
    const grid = toResultGrid(
      result({ columns: [{ name: "public_id", dataType: "uuid", kind: "other" }] }),
    );

    expect(grid.columns[0]?.type).toBe("uuid");
  });
});

describe("describeResult", () => {
  it.each([
    [result({ columns: [id], rows: [["1"]] }), "1 row"],
    [result({ columns: [id], rows: [["1"], ["2"]] }), "2 rows"],
    [result({ columns: [id] }), "0 rows"],
    [result({ columns: [id], rows: [["1"], ["2"]], truncated: true }), "First 2 rows"],
    [result({ rowsAffected: 1 }), "1 row affected"],
    [result({ rowsAffected: 1234 }), "1,234 rows affected"],
  ])("describes %j as %s", (given, expected) => {
    expect(describeResult(given)).toBe(expected);
  });
});
