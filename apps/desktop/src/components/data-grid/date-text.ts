import type { CalendarMode } from "@/components/data-grid/types.ts";
import { fromDay, toDay } from "@/lib/day.ts";

const dayFirst = /^(\d{4}-\d{2}-\d{2})((?:[ T].*)?)$/;

function parts(text: string): { day: Date; rest: string } | null {
  const [, day = "", rest = ""] = dayFirst.exec(text.trim()) ?? [];
  const date = fromDay(day);
  return date && !rest.endsWith("BC") ? { day: date, rest } : null;
}

/** The day a date is on, as it is written; undefined for what a calendar cannot show. */
export function dayOfText(text: string): Date | undefined {
  return parts(text)?.day;
}

/** The text with another day. The time, its fraction and its zone stay as they are. */
export function withDay(text: string, day: Date, mode: CalendarMode): string {
  const rest = parts(text)?.rest ?? "";
  return `${toDay(day)}${rest === "" && mode === "dayTime" ? " 00:00:00" : rest}`;
}
