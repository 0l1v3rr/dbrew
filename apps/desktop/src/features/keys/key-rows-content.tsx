import { useMemo } from "react";
import { DataGrid } from "@/components/data-grid/data-grid.tsx";
import type { KeyRows } from "@/features/keys/api.ts";
import { withoutEmptyColumns } from "@/features/keys/key-model.ts";
import { LoadMoreBar } from "@/features/keys/load-more-bar.tsx";
import { toResultGrid } from "@/features/query/query-result.ts";
import { usePreferences } from "@/features/settings/use-preferences.ts";
import { plural } from "@/features/users/access-model.ts";

/** The values are what matters here, and there are never more than three columns. */
const valueWidth = 480;

export type KeyRowsContentProps = {
  content: KeyRows;
  loadingMore: boolean;
  onLoadMore: () => void;
};

export function KeyRowsContent({
  content,
  loadingMore,
  onLoadMore,
}: KeyRowsContentProps): React.JSX.Element {
  const { fontSize } = usePreferences();
  const grid = useMemo(() => {
    const { columns, rows } = toResultGrid(withoutEmptyColumns(content));
    return {
      columns: columns.map((column, index) =>
        index === 1 && column.type !== "number" ? { ...column, width: valueWidth } : column,
      ),
      rows,
    };
  }, [content]);
  const total = plural(content.total ?? 0, "entry", "entries");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DataGrid
        className="min-h-0 flex-1"
        columns={grid.columns}
        rows={grid.rows}
        fontSize={fontSize}
        emptyMessage="There are no entries."
      />
      <LoadMoreBar
        label={
          content.cursor === null
            ? total
            : `${content.rows.length.toLocaleString("en-US")} of ${total}`
        }
        hasMore={content.cursor !== null}
        loading={loadingMore}
        onLoadMore={onLoadMore}
      />
    </div>
  );
}
