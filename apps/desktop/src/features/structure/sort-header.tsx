import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { TableHead } from "@/components/ui/table.tsx";
import type { RelationSort, SortKey } from "@/features/structure/structure-model.ts";
import { cn } from "@/lib/utils.ts";

export type SortHeaderProps = {
  label: string;
  sortKey: SortKey;
  sort: RelationSort;
  numeric?: boolean;
  onSort: (key: SortKey) => void;
};

export function SortHeader({
  label,
  sortKey,
  sort,
  numeric = false,
  onSort,
}: SortHeaderProps): React.JSX.Element {
  const active = sort.key === sortKey;
  const Arrow = sort.descending ? ArrowDownIcon : ArrowUpIcon;

  return (
    <TableHead
      aria-sort={active ? (sort.descending ? "descending" : "ascending") : "none"}
      className={cn(numeric && "text-right")}
    >
      <button
        type="button"
        onClick={() => {
          onSort(sortKey);
        }}
        className={cn(
          "inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
          active && "text-foreground",
        )}
      >
        {label}
        {active && <Arrow aria-hidden className="size-3" />}
      </button>
    </TableHead>
  );
}
