import { describe, expect, it } from "vitest";
import { splitCommands } from "@/components/sql-editor/split-commands.ts";
import { statementAtCursor } from "@/components/sql-editor/statement-at-cursor.ts";

function commands(text: string): string[] {
  return splitCommands(text).map((command) => command.text);
}

describe("splitCommands", () => {
  it("takes every line as a command and skips comments and empty lines", () => {
    expect(commands("GET a  \n\n# note\n  SCAN 0 MATCH a#b\r\nTTL a")).toEqual([
      "GET a",
      "SCAN 0 MATCH a#b",
      "TTL a",
    ]);
  });

  it("keeps a quoted text together over several lines", () => {
    const json = 'JSON.SET doc $ \'{\n  "a": "it\\\'s"\n}\'';

    expect(commands(`${json}\nGET a`)).toEqual([json, "GET a"]);
  });

  it("ends a command with an open quote at its line", () => {
    expect(commands('GET "a\nTTL a')).toEqual(['GET "a', "TTL a"]);
  });

  it("knows where a command is", () => {
    const text = "GET a\n  TTL b";

    expect(statementAtCursor(text, text.length, splitCommands)).toEqual({
      text: "TTL b",
      start: 8,
      end: 13,
    });
  });
});
