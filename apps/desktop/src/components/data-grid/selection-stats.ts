import type { CellValue, ColumnType } from "@/components/data-grid/types.ts";

export type StatsCell = {
  type: ColumnType;
  value: CellValue;
};

export type SelectionStats = {
  count: number;
  sum: string | null;
  average: string | null;
};

type Decimal = {
  units: bigint;
  scale: number;
};

const numberPattern = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d{1,4}))?$/i;

function parseDecimal(text: string): Decimal | null {
  const match = numberPattern.exec(text.trim());
  const [, sign = "", whole = "", fraction = "", exponent = "0"] = match ?? [];
  if (!match || whole + fraction === "") {
    return null;
  }
  const units = BigInt(`${sign}${whole}${fraction}`);
  const scale = fraction.length - Number(exponent);
  return scale < 0 ? { units: units * 10n ** BigInt(-scale), scale: 0 } : { units, scale };
}

function rescale(decimal: Decimal, scale: number): bigint {
  return decimal.units * 10n ** BigInt(scale - decimal.scale);
}

function divideRounded(dividend: bigint, divisor: bigint): bigint {
  const quotient = dividend / divisor;
  const remainder = dividend % divisor;
  const roundsAway = remainder * 2n >= divisor || remainder * 2n <= -divisor;
  if (!roundsAway) {
    return quotient;
  }
  return dividend < 0n ? quotient - 1n : quotient + 1n;
}

function formatDecimal({ units, scale }: Decimal): string {
  const digits = (units < 0n ? -units : units).toString().padStart(scale + 1, "0");
  const whole = digits.slice(0, digits.length - scale);
  const fraction = digits.slice(digits.length - scale).replace(/0+$/, "");
  const sign = units < 0n ? "-" : "";
  return fraction === "" ? `${sign}${whole}` : `${sign}${whole}.${fraction}`;
}

export function selectionStats(cells: readonly StatsCell[]): SelectionStats {
  const numbers = cells.flatMap(({ type, value }) => {
    const decimal = type === "number" && value !== null ? parseDecimal(value) : null;
    return decimal ? [decimal] : [];
  });

  if (numbers.length === 0) {
    return { count: cells.length, sum: null, average: null };
  }

  const scale = numbers.reduce((max, decimal) => Math.max(max, decimal.scale), 0);
  const sum = numbers.reduce((total, decimal) => total + rescale(decimal, scale), 0n);
  const averageScale = Math.max(scale, 2);
  const average = divideRounded(sum * 10n ** BigInt(averageScale - scale), BigInt(numbers.length));

  return {
    count: cells.length,
    sum: formatDecimal({ units: sum, scale }),
    average: formatDecimal({ units: average, scale: averageScale }),
  };
}
