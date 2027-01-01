import { describe, expect, it } from "vitest";
import { dayOfText, withDay } from "@/components/data-grid/date-text.ts";

const day = new Date(2027, 0, 31);

describe("withDay", () => {
  it.each([
    ["2026-05-01", "day", "2027-01-31"],
    ["2026-05-01 10:20:30.123456+00", "dayTime", "2027-01-31 10:20:30.123456+00"],
    ["2026-05-01T10:20:30Z", "dayTime", "2027-01-31T10:20:30Z"],
    ["", "day", "2027-01-31"],
    ["", "dayTime", "2027-01-31 00:00:00"],
    ["infinity", "dayTime", "2027-01-31 00:00:00"],
    ["0044-03-15 BC", "day", "2027-01-31"],
  ] as const)("changes only the day of %j (%s)", (text, mode, expected) => {
    expect(withDay(text, day, mode)).toBe(expected);
  });
});

describe("dayOfText", () => {
  it("reads the day as it is written, whatever the zone", () => {
    expect(dayOfText("2027-01-31 23:59:59-11")).toEqual(day);
  });

  it.each([
    "",
    "infinity",
    "0000-00-00",
    "2027-02-30",
    "294276-12-31",
    "0044-03-15 BC",
    "1767225600",
  ])("has no day for %j", (text) => {
    expect(dayOfText(text)).toBeUndefined();
  });
});
