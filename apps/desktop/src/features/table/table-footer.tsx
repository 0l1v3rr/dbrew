import type { ReadOnlyReason } from "@/bindings.gen.ts";
import type { SelectionStats } from "@/components/data-grid/selection-stats.ts";
import { OptionSelect } from "@/components/option-select.tsx";
import { ProductionBadge } from "@/components/production-badge.tsx";
import { ReadOnlyBadge } from "@/components/read-only-badge.tsx";
import { StatusBar } from "@/components/status-bar.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { rowLimits } from "@/features/settings/preferences-store.ts";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyPlusIcon,
  PlusIcon,
  RotateCwIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react";

export type TableFooterProps = {
  loading: boolean;
  saving: boolean;
  pendingCount: number;
  selectedCount: number;
  stats: SelectionStats | null;
  readOnly: ReadOnlyReason | null;
  production: boolean;
  rows: string;
  /** The rows are being counted. */
  counting: boolean;
  /** There are more rows than the page shows, so counting them says something. */
  countable: boolean;
  milliseconds: number | null;
  limit: number;
  refreshSeconds: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onReload: () => void;
  onCountRows: () => void;
  onStopCounting: () => void;
  onSave: () => void;
  onCancel: () => void;
  onAddRow: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onRefreshSecondsChange: (seconds: number) => void;
  onLimitChange: (limit: number) => void;
  onPrevious: () => void;
  onNext: () => void;
};

const readOnlyReasons: Record<ReadOnlyReason, string> = {
  view: "A view cannot be edited.",
  noPrimaryKey: "This table has no primary key, so its rows cannot be told apart.",
  noPermission: "This database user may only read this table.",
};

const refreshOptions = [
  { label: "Refresh Off", value: "0" },
  ...[5, 10, 30, 60].map((seconds) => ({
    label: `Every ${String(seconds)}s`,
    value: String(seconds),
  })),
];

const selectClassName =
  "min-w-0 gap-1 border-transparent px-1.5 text-xs shadow-none data-[size=sm]:h-6 dark:bg-transparent";

function describeStats({ count, sum, average }: SelectionStats): string {
  const total = sum === null ? "" : `, Sum ${sum}`;
  const mean = average === null ? "" : `, Average ${average}`;
  return `Count ${count.toLocaleString()}${total}${mean}`;
}

const divider = (
  <Separator orientation="vertical" className="mx-1 data-vertical:h-4 data-vertical:self-center" />
);

export function TableFooter({
  loading,
  saving,
  pendingCount,
  selectedCount,
  stats,
  readOnly,
  production,
  rows,
  counting,
  countable,
  milliseconds,
  limit,
  refreshSeconds,
  hasPrevious,
  hasNext,
  onReload,
  onCountRows,
  onStopCounting,
  onSave,
  onCancel,
  onAddRow,
  onDuplicate,
  onDelete,
  onRefreshSecondsChange,
  onLimitChange,
  onPrevious,
  onNext,
}: TableFooterProps): React.JSX.Element {
  const locked = readOnly !== null;
  const noSelection = locked || selectedCount === 0;
  const selected = selectedCount === 1 ? "Row" : `${selectedCount.toLocaleString()} Rows`;
  const limits = [...new Set([...rowLimits, limit])].sort((a, b) => a - b);

  return (
    <StatusBar className="@container h-9 [scrollbar-width:none] gap-0.5 overflow-x-auto px-1.5">
      <TooltipIconButton
        label="Reload"
        shortcut={["mod", "r"]}
        size="icon-xs"
        variant={refreshSeconds > 0 ? "secondary" : "ghost"}
        disabled={loading}
        onClick={onReload}
      >
        {loading ? <Spinner /> : <RotateCwIcon />}
      </TooltipIconButton>
      <OptionSelect
        label="Auto-refresh"
        className={selectClassName}
        options={refreshOptions}
        value={String(refreshSeconds)}
        onValueChange={(value) => {
          onRefreshSecondsChange(Number(value));
        }}
      />
      {divider}
      <TooltipIconButton
        label="Save Changes"
        shortcut={["mod", "s"]}
        size="xs"
        variant={pendingCount > 0 ? "default" : "ghost"}
        disabled={pendingCount === 0 || saving}
        onClick={onSave}
      >
        {saving ? <Spinner data-icon="inline-start" /> : <CheckIcon data-icon="inline-start" />}
        <span className="@max-2xl:hidden">Save</span>
      </TooltipIconButton>
      <TooltipIconButton
        label="Cancel Changes"
        size="xs"
        disabled={pendingCount === 0 || saving}
        onClick={onCancel}
      >
        <Undo2Icon data-icon="inline-start" />
        <span className="@max-2xl:hidden">Cancel</span>
      </TooltipIconButton>
      {pendingCount > 0 && (
        <span className="px-1.5 font-medium whitespace-nowrap text-warning">
          {pendingCount.toLocaleString()} <span className="@max-2xl:hidden">pending</span>
        </span>
      )}
      {divider}
      <TooltipIconButton label="Add Row" size="xs" disabled={locked} onClick={onAddRow}>
        <PlusIcon data-icon="inline-start" />
        <span className="@max-4xl:hidden">Add Row</span>
      </TooltipIconButton>
      <TooltipIconButton
        label={noSelection ? "Duplicate Rows" : `Duplicate ${selected}`}
        size="xs"
        disabled={noSelection}
        onClick={onDuplicate}
      >
        <CopyPlusIcon data-icon="inline-start" />
        <span className="@max-4xl:hidden">Duplicate</span>
      </TooltipIconButton>
      <TooltipIconButton
        label={noSelection ? "Delete Rows" : `Delete ${selected}`}
        size="xs"
        disabled={noSelection}
        onClick={onDelete}
      >
        <Trash2Icon data-icon="inline-start" />
        <span className="@max-4xl:hidden">Delete</span>
      </TooltipIconButton>
      {readOnly && <ReadOnlyBadge reason={readOnlyReasons[readOnly]} className="ml-1.5" />}
      {production && <ProductionBadge className="ml-1.5" />}
      {stats && (
        <span className="min-w-0 flex-1 truncate px-1.5 text-right" title={describeStats(stats)}>
          {stats.sum === null ? (
            <>
              Count <span className="text-foreground">{stats.count.toLocaleString()}</span>
            </>
          ) : (
            <>
              <span className="mr-2 @max-5xl:hidden">
                Count <span className="text-foreground">{stats.count.toLocaleString()}</span>
              </span>{" "}
              Sum <span className="text-foreground">{stats.sum}</span>{" "}
              <span className="ml-2 @max-5xl:hidden">Average</span>
              <span className="ml-2 @5xl:hidden">Avg</span>{" "}
              <span className="text-foreground">{stats.average}</span>
            </>
          )}
        </span>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        {milliseconds !== null && (
          <span className="px-1.5 whitespace-nowrap @max-4xl:hidden">{milliseconds} ms</span>
        )}
        {divider}
        <TooltipIconButton
          label="Previous Rows"
          size="icon-xs"
          disabled={!hasPrevious || loading}
          onClick={onPrevious}
        >
          <ChevronLeftIcon />
        </TooltipIconButton>
        {counting ? (
          <TooltipIconButton
            label="Stop Counting"
            size="xs"
            className="px-1 font-normal"
            onClick={onStopCounting}
          >
            <Spinner data-icon="inline-start" />
            {rows}
          </TooltipIconButton>
        ) : countable ? (
          <TooltipIconButton
            label="Count Rows"
            description="Counts them exactly. On a large table this can take a while."
            size="xs"
            className="px-1 font-normal"
            onClick={onCountRows}
          >
            {rows}
          </TooltipIconButton>
        ) : (
          <span className="px-1 whitespace-nowrap text-foreground">{rows}</span>
        )}
        <TooltipIconButton
          label="Next Rows"
          size="icon-xs"
          disabled={!hasNext || loading}
          onClick={onNext}
        >
          <ChevronRightIcon />
        </TooltipIconButton>
        {divider}
        <OptionSelect
          label="Row limit"
          className={selectClassName}
          options={limits.map((value) => ({
            label: `Limit ${value.toLocaleString()}`,
            value: String(value),
          }))}
          value={String(limit)}
          onValueChange={(value) => {
            onLimitChange(Number(value));
          }}
        />
      </div>
    </StatusBar>
  );
}
