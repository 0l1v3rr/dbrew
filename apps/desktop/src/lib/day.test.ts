import { describe, expect, it } from "vitest";
import { formatDay, fromDay, toDay } from "@/lib/day.ts";

describe("a day", () => {
  it.each(["2027-01-31", "2028-02-29", "2026-12-01"])("%s stays the same day", (day) => {
    const date = fromDay(day);

    expect(date && toDay(date)).toBe(day);
  });

  it.each(["", "2027-02-30", "31.01.2027"])("is not %j", (text) => {
    expect(fromDay(text)).toBeUndefined();
  });

  it("is written with the name of the month", () => {
    expect(formatDay(new Date(2027, 0, 31))).toBe("Jan 31, 2027");
  });
});
