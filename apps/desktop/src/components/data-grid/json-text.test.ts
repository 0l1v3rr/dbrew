import { describe, expect, it } from "vitest";
import {
  compactJsonText,
  formatJsonText,
  keepJsonLayout,
} from "@/components/data-grid/json-text.ts";

describe("formatJsonText", () => {
  it("puts every entry on a line of its own", () => {
    expect(formatJsonText('{"a":1,"b":[true,null],"c":{},"d":[]}')).toBe(
      '{\n  "a": 1,\n  "b": [\n    true,\n    null\n  ],\n  "c": {},\n  "d": []\n}',
    );
  });

  it.each([
    ["a number beyond what JavaScript can hold", '{"id": 9007199254740993, "x": 1.10}'],
    ["the same key twice", '{"a": 1, "a": 2}'],
    ["escapes and brackets inside a string", '{"a": "x\\"{[,: \\u00e1"}'],
  ])("keeps %s", (_name, text) => {
    expect(compactJsonText(formatJsonText(text))).toBe(compactJsonText(text));
  });

  it.each(["", "null", '"text"', "12", "{not json", "[1,]"])("leaves %j as it is", (text) => {
    expect(formatJsonText(text)).toBe(text);
  });
});

describe("keepJsonLayout", () => {
  const original = '{"id": 9007199254740993, "tags": ["a"]}';

  it("gives the original back when only the layout is another one", () => {
    expect(keepJsonLayout(formatJsonText(original), original)).toBe(original);
  });

  it("writes one line when the original had one", () => {
    const edited = formatJsonText(original).replace('"a"', '"b"');

    expect(keepJsonLayout(edited, original)).toBe('{"id":9007199254740993,"tags":["b"]}');
  });

  it("keeps the lines when the original had some", () => {
    expect(keepJsonLayout('{\n  "a": 2\n}', '{\n  "a": 1\n}')).toBe('{\n  "a": 2\n}');
  });
});
