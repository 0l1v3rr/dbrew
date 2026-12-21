import { describe, expect, it } from "vitest";
import { selectionStats, type StatsCell } from "@/components/data-grid/selection-stats.ts";

function numbers(...values: string[]): StatsCell[] {
  return values.map((value) => ({ type: "number", value }));
}

describe("selectionStats", () => {
  it("sums decimals exactly", () => {
    expect(selectionStats(numbers("0.1", "0.2"))).toEqual({
      count: 2,
      sum: "0.3",
      average: "0.15",
    });
  });

  it("keeps money values exact beyond float precision", () => {
    const stats = selectionStats(numbers("9007199254740993.10", "0.20", "-0.31"));

    expect(stats.sum).toBe("9007199254740992.99");
    expect(stats.average).toBe("3002399751580331");
  });

  it("counts text and NULL cells but leaves them out of Sum and Average", () => {
    const stats = selectionStats([
      ...numbers("10", "20"),
      { type: "number", value: null },
      { type: "text", value: "30" },
      { type: "text", value: null },
    ]);

    expect(stats).toEqual({ count: 5, sum: "30", average: "15" });
  });

  it("has no Sum or Average without numbers", () => {
    expect(
      selectionStats([
        { type: "text", value: "a" },
        { type: "boolean", value: "true" },
      ]),
    ).toEqual({ count: 2, sum: null, average: null });
  });

  it("rounds the average to the digits of the values, at least two", () => {
    expect(selectionStats(numbers("1", "1", "2")).average).toBe("1.33");
    expect(selectionStats(numbers("0.10", "0.25")).average).toBe("0.18");
    expect(selectionStats(numbers("0.001", "0.002")).average).toBe("0.002");
    expect(selectionStats(numbers("-1", "-1", "-2")).average).toBe("-1.33");
    expect(selectionStats(numbers("2", "1", "2")).average).toBe("1.67");
  });

  it("reads exponents, signs and bare fractions", () => {
    expect(selectionStats(numbers("1.5e+3", "2E-2", "+.5", "-3.")).sum).toBe("1497.52");
  });

  it("skips numbers it cannot read exactly", () => {
    const stats = selectionStats(numbers("NaN", "Infinity", "1e99999", "abc", "", "4"));

    expect(stats).toEqual({ count: 6, sum: "4", average: "4" });
  });
});
