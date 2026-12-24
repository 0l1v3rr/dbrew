import { describe, expect, it } from "vitest";

const sources = import.meta.glob<string>(
  ["../**/*.tsx", "!../components/ui/**", "!../**/*.test.tsx"],
  { query: "?raw", import: "default", eager: true },
);

const button = /<(Button|TooltipIconButton)\b(?:(?!<\/\1>)[\s\S])*<\/\1>/g;

describe("buttons that delete", () => {
  it("are red, or turn red on hover", () => {
    const deleting = Object.entries(sources).flatMap(([file, source]) =>
      [...source.matchAll(button)]
        .filter(([text]) => /<(Trash2Icon|EraserIcon)\b/.test(text))
        .map(([text]) => ({ file, text })),
    );
    const plain = deleting.filter(
      ({ text }) => !/variant="destructive"|hover:text-destructive/.test(text),
    );

    expect(deleting.length).toBeGreaterThan(3);
    expect(plain).toEqual([]);
  });
});
