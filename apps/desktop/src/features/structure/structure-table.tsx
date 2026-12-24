import { Table } from "@/components/ui/table.tsx";
import { cn } from "@/lib/utils.ts";

/** The compact table of the Structure tab: 13 px rows under small muted headers. */
export function StructureTable({
  className,
  ...props
}: React.ComponentProps<typeof Table>): React.JSX.Element {
  return (
    <Table
      className={cn(
        "text-[13px] [&_td]:px-3 [&_td]:py-1.5 [&_th]:h-8 [&_th]:px-3 [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}
