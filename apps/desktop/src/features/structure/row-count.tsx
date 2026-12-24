import { CalculatorIcon } from "lucide-react";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import type { RelationSummary } from "@/features/structure/api.ts";
import { formatRows } from "@/features/structure/structure-model.ts";
import type { RowCounts } from "@/features/table/use-row-counts.ts";

export type RowCountProps = {
  relation: RelationSummary;
  counts: RowCounts;
};

/** The rows of a relation: the estimate, and a button that counts them exactly. */
export function RowCount({ relation, counts }: RowCountProps): React.JSX.Element {
  const count = counts.get(relation.id);
  const counting = count !== undefined && "runId" in count;
  const rows =
    count && "rows" in count
      ? count.rows.toLocaleString("en-US")
      : relation.rows === null
        ? null
        : formatRows(relation.rows);

  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      {rows}
      <TooltipIconButton
        label={counting ? "Stop Counting" : `Count the Rows of ${relation.name}`}
        side="right"
        size="icon-xs"
        className="-mr-1 text-muted-foreground"
        onClick={() => {
          if (counting) {
            counts.stop(relation.id);
          } else {
            counts.start(relation.id);
          }
        }}
      >
        {counting ? <Spinner /> : <CalculatorIcon />}
      </TooltipIconButton>
    </span>
  );
}
