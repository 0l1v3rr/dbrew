import {
  BracesIcon,
  CalendarIcon,
  FingerprintIcon,
  HashIcon,
  KeyRoundIcon,
  ToggleLeftIcon,
  TypeIcon,
} from "lucide-react";
import type { ColumnType, DataGridColumn } from "@/components/data-grid/types.ts";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";

const typeIcons: Record<ColumnType, React.ComponentType<{ className?: string }>> = {
  text: TypeIcon,
  number: HashIcon,
  boolean: ToggleLeftIcon,
  json: BracesIcon,
  datetime: CalendarIcon,
  uuid: FingerprintIcon,
};

const barWidths = [72, 48, 86, 60, 38, 66, 54, 80];

export type DataGridLoadingProps = {
  columns: readonly DataGridColumn[];
  widthOf: (column: DataGridColumn) => number;
  className?: string;
};

export function DataGridLoading({
  columns,
  widthOf,
  className,
}: DataGridLoadingProps): React.JSX.Element {
  return (
    <div
      role="status"
      aria-label="Loading rows"
      className={cn("relative overflow-hidden bg-background", className)}
    >
      <div className="flex h-8 border-b bg-muted/40">
        <div className="w-11 shrink-0 border-r" />
        {columns.map((column) => {
          const Icon = column.primaryKey ? KeyRoundIcon : typeIcons[column.type];
          return (
            <div
              key={column.id}
              style={{ width: widthOf(column) }}
              className="flex shrink-0 items-center gap-1.5 border-r px-2 text-xs font-medium text-muted-foreground"
            >
              <Icon className="size-3.5 shrink-0" />
              <span className="truncate">{column.title}</span>
            </div>
          );
        })}
      </div>
      {barWidths.map((_, row) => (
        <div key={row} className="flex h-[30px] border-b border-border/60">
          <div className="flex w-11 shrink-0 items-center justify-end border-r pr-2">
            <Skeleton className="h-2 w-3" />
          </div>
          {columns.map((column, index) => (
            <div
              key={column.id}
              style={{ width: widthOf(column) }}
              className={cn(
                "flex shrink-0 items-center border-r px-2",
                column.type === "number" && "justify-end",
              )}
            >
              <Skeleton
                className="h-2.5"
                style={{ width: `${String(barWidths[(row + index * 3) % barWidths.length])}%` }}
              />
            </div>
          ))}
        </div>
      ))}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-background to-transparent" />
      <div className="absolute inset-x-0 bottom-4 flex justify-center">
        <span className="flex items-center gap-2 rounded-full border bg-popover px-3 py-1 text-xs text-muted-foreground shadow-sm">
          <Spinner className="size-3" />
          Loading rows
        </span>
      </div>
    </div>
  );
}
