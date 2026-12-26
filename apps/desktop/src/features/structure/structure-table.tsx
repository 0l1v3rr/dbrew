import { Table } from "@/components/ui/table.tsx";
import { cn } from "@/lib/utils.ts";

/**
 * A table that looks like the data grid: the tinted header, a line between the columns, mono
 * values and the same row height. The header stays while the rows scroll. The last cell of a row
 * is the space that is left. The borders are separate: collapsed ones do not stay with a sticky
 * header.
 */
export function StructureTable({
  className,
  ...props
}: React.ComponentProps<typeof Table>): React.JSX.Element {
  return (
    <div className="min-h-0 flex-1 overflow-auto [&_[data-slot=table-container]]:overflow-visible">
      <Table
        className={cn(
          "border-separate border-spacing-0 font-mono text-[13px]",
          "[&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:h-8 [&_th]:border-r [&_th]:border-b [&_th]:bg-grid-header [&_th]:px-2.5 [&_th]:font-sans [&_th]:text-xs [&_th]:font-semibold [&_th]:text-foreground/85",
          "[&_td]:h-[30px] [&_td]:border-r [&_td]:border-b [&_td]:border-b-border/60 [&_td]:px-2.5 [&_td]:py-0",
          // The generated cells lose their right padding next to a checkbox, which is then off center.
          "[&_td:has([role=checkbox])]:pr-2.5 [&_th:has([role=checkbox])]:pr-2.5",
          "[&_tr>:last-child]:border-r-0",
          className,
        )}
        {...props}
      />
    </div>
  );
}
