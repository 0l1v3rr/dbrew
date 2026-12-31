import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { cn } from "@/lib/utils.ts";

export type LoadMoreBarProps = {
  label: string;
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
  /** Actions on the left. */
  children?: React.ReactNode;
};

/** Under something that comes in pages: how much is there, and the next page. */
export function LoadMoreBar({
  label,
  hasMore,
  loading,
  onLoadMore,
  children,
}: LoadMoreBarProps): React.JSX.Element {
  return (
    <div
      className={cn(
        "@container flex h-9 shrink-0 items-center gap-0.5 border-t px-3 text-xs text-muted-foreground tabular-nums",
        children && "px-1.5",
      )}
    >
      {children}
      <span className={cn("truncate", children && "ml-auto px-1.5")}>{label}</span>
      {hasMore && (
        <Button
          size="xs"
          variant="outline"
          className={cn("ml-auto", children && "ml-0")}
          disabled={loading}
          onClick={onLoadMore}
        >
          {loading && <Spinner data-icon="inline-start" />}
          Load More
        </Button>
      )}
    </div>
  );
}
