import { Button } from "@/components/ui/button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";

export type LoadMoreBarProps = {
  label: string;
  hasMore: boolean;
  loading: boolean;
  onLoadMore: () => void;
};

/** Under something that comes in pages: how much is there, and the next page. */
export function LoadMoreBar({
  label,
  hasMore,
  loading,
  onLoadMore,
}: LoadMoreBarProps): React.JSX.Element {
  return (
    <div className="flex h-9 shrink-0 items-center gap-2 border-t px-3 text-xs text-muted-foreground tabular-nums">
      <span className="truncate">{label}</span>
      {hasMore && (
        <Button
          size="xs"
          variant="outline"
          className="ml-auto"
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
