import { PlusIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { DataGrid } from "@/components/data-grid/data-grid.tsx";
import {
  countPendingChanges,
  type PendingChanges,
  type PendingChangesAction,
} from "@/components/data-grid/pending-changes.ts";
import { PendingActions } from "@/components/pending-actions.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import type { KeyKind, KeyRows } from "@/features/keys/api.ts";
import { newEntry } from "@/features/keys/key-change-model.ts";
import { toEntryGrid } from "@/features/keys/key-model.ts";
import { LoadMoreBar } from "@/features/keys/load-more-bar.tsx";
import { usePreferences } from "@/features/settings/use-preferences.ts";
import { plural } from "@/features/users/access-model.ts";

const noKeys: readonly string[] = [];

export type KeyRowsContentProps = {
  kind: KeyKind;
  content: KeyRows;
  changes: PendingChanges;
  loadingMore: boolean;
  onLoadMore: () => void;
  onChange: (action: PendingChangesAction) => void;
  onReview: () => void;
};

export function KeyRowsContent({
  kind,
  content,
  changes,
  loadingMore,
  onLoadMore,
  onChange,
  onReview,
}: KeyRowsContentProps): React.JSX.Element {
  const { fontSize } = usePreferences();
  const [selected, setSelected] = useState(noKeys);
  const grid = useMemo(() => toEntryGrid(kind, content), [kind, content]);
  const total = plural(content.total ?? 0, "entry", "entries");
  // The entries of a stream never change: they are only added and deleted.
  const editable = kind !== "stream";

  const remove = (rowKeys: readonly string[]): void => {
    onChange({ type: "delete", rowKeys });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DataGrid
        className="min-h-0 flex-1"
        columns={grid.columns}
        rows={grid.rows}
        pendingChanges={changes}
        fontSize={fontSize}
        emptyMessage="There are no entries."
        onEdit={
          editable
            ? (edits) => {
                onChange({ type: "edit", edits });
              }
            : undefined
        }
        onDeleteRows={remove}
        onRestoreRows={(rowKeys) => {
          onChange({ type: "restore", rowKeys });
        }}
        onSelectionChange={(selection) => {
          setSelected(selection.rowKeys);
        }}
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
      >
        <PendingActions
          count={countPendingChanges(changes)}
          action="Review"
          onAction={onReview}
          onCancel={() => {
            onChange({ type: "discard" });
          }}
        />
        <Separator
          orientation="vertical"
          className="mx-1 data-vertical:h-4 data-vertical:self-center"
        />
        {editable && (
          <TooltipIconButton
            label="Add Entry"
            size="xs"
            onClick={() => {
              onChange({ type: "insert", rows: [newEntry(content)] });
            }}
          >
            <PlusIcon data-icon="inline-start" />
            <span className="@max-2xl:hidden">Add Entry</span>
          </TooltipIconButton>
        )}
        <TooltipIconButton
          label={selected.length > 1 ? `Delete ${String(selected.length)} Entries` : "Delete Entry"}
          size="xs"
          className="hover:text-destructive"
          disabled={selected.length === 0}
          onClick={() => {
            remove(selected);
          }}
        >
          <Trash2Icon data-icon="inline-start" />
          <span className="@max-2xl:hidden">Delete</span>
        </TooltipIconButton>
      </LoadMoreBar>
    </div>
  );
}
