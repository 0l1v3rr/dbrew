import { PendingActions } from "@/components/pending-actions.tsx";
import { StatusBar } from "@/components/status-bar.tsx";

export type PendingBarProps = {
  /** What the ticks mean. */
  hint: string;
  count: number;
  onReview: () => void;
  onCancel: () => void;
};

/** The bottom bar of a list of boxes, like the one of a table. */
export function PendingBar({
  hint,
  count,
  onReview,
  onCancel,
}: PendingBarProps): React.JSX.Element {
  return (
    <StatusBar className="@container h-9 gap-0.5 px-1.5">
      <PendingActions count={count} action="Review" onAction={onReview} onCancel={onCancel} />
      <span className="ml-auto min-w-0 truncate px-1.5">{hint}</span>
    </StatusBar>
  );
}
