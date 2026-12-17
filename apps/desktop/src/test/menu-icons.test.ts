import { describe, expect, it } from "vitest";

const sources = import.meta.glob<string>(
  ["../**/*.tsx", "!../components/ui/**", "!../**/*.test.tsx"],
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);

const menuItem =
  /<(ContextMenuItem|DropdownMenuItem|ContextMenuSubTrigger|DropdownMenuSubTrigger)\b/g;
const startsWithIcon = /^(\{[^}]*?(\?|&&)\s*)?<[A-Z]\w*Icon\b/;

function tagEnd(source: string, from: number): number {
  let depth = 0;
  for (let index = from; index < source.length; index += 1) {
    const character = source[index];
    if (character === "{") {
      depth += 1;
    } else if (character === "}") {
      depth -= 1;
    } else if (character === ">" && depth === 0) {
      return index;
    }
  }
  return source.length;
}

function itemsWithoutIcon(file: string, source: string): string[] {
  return [...source.matchAll(menuItem)].flatMap((match) => {
    const end = tagEnd(source, match.index + match[0].length);
    const content = source.slice(end + 1).trimStart();
    if (startsWithIcon.test(content)) {
      return [];
    }
    const line = source.slice(0, match.index).split("\n").length;
    return [`${file}:${String(line)}`];
  });
}

describe("menus", () => {
  it("start every item with an icon", () => {
    const missing = Object.entries(sources).flatMap(([file, source]) =>
      itemsWithoutIcon(file, source),
    );

    expect(Object.keys(sources).length).toBeGreaterThan(50);
    expect(missing).toEqual([]);
  });
});
