import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import type { RelationSummary } from "@/features/structure/api.ts";
import { formatRows } from "@/features/structure/structure-model.ts";
import type { RowCounts } from "@/features/table/use-row-counts.ts";

export type RowCountButtonProps = {
  relation: RelationSummary;
  counts: RowCounts;
};

/**
 * The rows of a relation: the estimate, and after a click the exact number. The hint is a plain
 * title, because a tooltip would cover the row above.
 */
export function RowCountButton({ relation, counts }: RowCountButtonProps): React.JSX.Element {
  const count = counts.get(relation.id);
  const look = "-mx-1.5 h-5 px-1.5 text-[13px] font-normal tabular-nums";

  if (count && "runId" in count) {
    return (
      <Button
        variant="ghost"
        size="xs"
        aria-label="Stop Counting"
        title="Stop Counting"
        className={look}
        onClick={() => {
          counts.stop(relation.id);
        }}
      >
        <Spinner />
      </Button>
    );
  }

  return (
    <Button
      variant="ghost"
      size="xs"
      aria-label={`Count the Rows of ${relation.name}`}
      title="Count the rows exactly. On a large table this can take a while."
      className={look}
      onClick={() => {
        counts.start(relation.id);
      }}
    >
      {count ? (
        count.rows.toLocaleString("en-US")
      ) : relation.rows === null ? (
        <span className="text-muted-foreground">Count</span>
      ) : (
        formatRows(relation.rows)
      )}
    </Button>
  );
}
