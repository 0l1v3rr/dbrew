import { describe, expect, it } from "vitest";
import { splitStatements, statementAtCursor } from "@/components/sql-editor/statement-at-cursor.ts";

function textAt(sql: string, marker = "|"): string | undefined {
  const offset = sql.indexOf(marker);
  const source = sql.slice(0, offset) + sql.slice(offset + marker.length);

  return statementAtCursor(source, offset)?.text;
}

describe("splitStatements", () => {
  it("splits on semicolons and drops the terminators", () => {
    const statements = splitStatements("select 1; select 2;");

    expect(statements.map((statement) => statement.text)).toEqual(["select 1", "select 2"]);
  });

  it.each([
    ["single quotes", "select 'a;b' as x; select 2", "select 'a;b' as x"],
    ["double quotes", 'select "a;b" from t; select 2', 'select "a;b" from t'],
    ["backticks", "select `a;b` from t; select 2", "select `a;b` from t"],
    ["escaped quotes", "select 'it''s;fine'; select 2", "select 'it''s;fine'"],
    ["dollar quotes", "do $$ begin; end $$; select 2", "do $$ begin; end $$"],
    ["tagged dollar quotes", "do $fn$ a; b $fn$; select 2", "do $fn$ a; b $fn$"],
    ["line comments", "select 1 -- not; here\nfrom t; select 2", "select 1 -- not; here\nfrom t"],
    ["block comments", "select /* a; b */ 1; select 2", "select /* a; b */ 1"],
  ])("ignores semicolons inside %s", (_, sql, first) => {
    const statements = splitStatements(sql);

    expect(statements[0]?.text).toBe(first);
    expect(statements).toHaveLength(2);
  });

  it("treats a blank line as a statement boundary", () => {
    const statements = splitStatements("select 1\nfrom t\n\nselect 2");

    expect(statements.map((statement) => statement.text)).toEqual(["select 1\nfrom t", "select 2"]);
  });

  it("skips comments that are not part of a statement", () => {
    const statements = splitStatements("-- header\n/* note */\nselect 1;");

    expect(statements.map((statement) => statement.text)).toEqual(["select 1"]);
  });

  it("returns nothing for whitespace and comments only", () => {
    expect(splitStatements("  -- nothing\n\n")).toEqual([]);
  });
});

describe("statementAtCursor", () => {
  it("returns the statement the cursor is in", () => {
    expect(textAt("select 1;\nselect | 2;\nselect 3;")).toBe("select  2");
  });

  it("returns the statement right before the cursor on the same line", () => {
    expect(textAt("select 1;|\nselect 2;")).toBe("select 1");
  });

  it("returns the next statement when the cursor is on a comment above it", () => {
    expect(textAt("select 1;\n\n-- count| orders\nselect count(*) from orders;")).toBe(
      "select count(*) from orders",
    );
  });

  it("returns the statement above an empty line", () => {
    expect(textAt("select 1;\n|")).toBe("select 1");
  });

  it("returns the statement above when blank lines separate the cursor from both", () => {
    expect(textAt("select 1;\n\n|\n\nselect 2;")).toBe("select 1");
  });

  it("returns the first statement when the cursor is far above it", () => {
    expect(textAt("|\n\n\nselect 1;\n\nselect 2;")).toBe("select 1");
  });

  it("returns nothing when there is no statement", () => {
    expect(textAt("-- nothing|\n")).toBeUndefined();
  });

  it("finds a multi-line statement from any of its lines", () => {
    expect(textAt("select id,\n  name|\nfrom customers\nwhere id = 1;")).toBe(
      "select id,\n  name\nfrom customers\nwhere id = 1",
    );
  });
});
