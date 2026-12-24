import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SqlText } from "@/features/structure/sql-text.tsx";

function colored(sql: string): (readonly [string | null, string])[] {
  const { container } = render(<SqlText>{sql}</SqlText>);
  return [...container.querySelectorAll("span[class]")].map((part) => [
    part.textContent,
    part.className.replace("text-syntax-", ""),
  ]);
}

describe("SqlText", () => {
  it("colors strings, numbers, keywords, calls and operators", () => {
    expect(colored("length(code) = 3 AND code <> 'it''s'")).toEqual([
      ["length", "function"],
      ["=", "operator"],
      ["3", "number"],
      ["AND", "keyword"],
      ["<>", "operator"],
      ["'it''s'", "string"],
    ]);
  });

  it("leaves names alone, also quoted ones that look like something else", () => {
    expect(colored('"not" + `10` + order1')).toEqual([]);
  });

  it.each(["", "now()", "'a' || b", "price >= 0::numeric"])("keeps the text of %s", (sql) => {
    const { container } = render(<SqlText>{sql}</SqlText>);

    expect(container).toHaveTextContent(sql, { normalizeWhitespace: false });
  });
});
