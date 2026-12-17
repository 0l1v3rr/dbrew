import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EngineList } from "@/features/engines/engine-list.tsx";

describe("EngineList", () => {
  it("lists every engine the app supports, also outside the desktop app", () => {
    render(<EngineList />);

    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "PostgreSQL",
      "MySQLComing Soon",
      "MariaDBComing Soon",
      "SQLiteComing Soon",
      "RedisComing Soon",
    ]);
  });
});
