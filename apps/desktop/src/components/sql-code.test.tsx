import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SqlCode } from "@/components/sql-code.tsx";

const loadSqlHighlighter = vi.hoisted(() => vi.fn());
vi.mock("@/components/sql-editor/highlight-sql.ts", () => ({ loadSqlHighlighter }));

describe("SqlCode", () => {
  it("colors the SQL once the highlighter is there", async () => {
    loadSqlHighlighter.mockResolvedValue((sql: string) => [
      { text: sql, style: { fontStyle: "italic" } },
    ]);

    render(<SqlCode>DROP TABLE a;</SqlCode>);

    await waitFor(() => {
      expect(screen.getByText("DROP TABLE a;")).toHaveStyle({ fontStyle: "italic" });
    });
  });

  it("keeps the plain SQL when the highlighter cannot load", async () => {
    loadSqlHighlighter.mockRejectedValue(new Error("no chunk"));

    const { container } = render(<SqlCode>DROP TABLE a;</SqlCode>);
    await waitFor(() => {
      expect(loadSqlHighlighter).toHaveBeenCalled();
    });

    expect(container).toHaveTextContent("DROP TABLE a;");
  });
});
