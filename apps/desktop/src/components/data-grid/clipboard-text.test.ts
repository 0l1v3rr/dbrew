import { describe, expect, it } from "vitest";
import { fromClipboardText, toClipboardText } from "@/components/data-grid/clipboard-text.ts";

describe("toClipboardText", () => {
  it("separates cells with tabs and rows with newlines", () => {
    expect(
      toClipboardText([
        ["1", "Ada"],
        ["2", "Grace"],
      ]),
    ).toBe("1\tAda\n2\tGrace");
  });

  it("copies NULL as an empty cell", () => {
    expect(toClipboardText([["1", null, "x"]])).toBe("1\t\tx");
  });

  it("quotes cells that contain tabs, newlines or quotes", () => {
    expect(toClipboardText([['say "hi"', "a\tb", "line 1\nline 2"]])).toBe(
      '"say ""hi"""\t"a\tb"\t"line 1\nline 2"',
    );
  });
});

describe("fromClipboardText", () => {
  it("reads a single value", () => {
    expect(fromClipboardText("Ada")).toEqual([["Ada"]]);
  });

  it("reads rows and cells", () => {
    expect(fromClipboardText("1\tAda\n2\tGrace")).toEqual([
      ["1", "Ada"],
      ["2", "Grace"],
    ]);
  });

  it("ignores the newline a spreadsheet adds at the end", () => {
    expect(fromClipboardText("1\tAda\r\n2\tGrace\r\n")).toEqual([
      ["1", "Ada"],
      ["2", "Grace"],
    ]);
  });

  it("keeps empty cells", () => {
    expect(fromClipboardText("1\t\tx")).toEqual([["1", "", "x"]]);
  });

  it("returns nothing for empty text", () => {
    expect(fromClipboardText("")).toEqual([]);
  });

  it("reads back what toClipboardText wrote", () => {
    const rows = [
      ['say "hi"', "a\tb", "line 1\nline 2"],
      ["plain", "", '"'],
    ];

    expect(fromClipboardText(toClipboardText(rows))).toEqual(rows);
  });
});
