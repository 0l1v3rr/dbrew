import { FilterIcon, XIcon } from "lucide-react";
import { lazy, Suspense, useMemo } from "react";
import type { TableColumn } from "@/bindings.gen.ts";
import { Shortcut } from "@/components/shortcut.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Separator } from "@/components/ui/separator.tsx";

const SqlFilterInput = lazy(async () => ({
  default: (await import("@/components/sql-editor/sql-filter-input.tsx")).SqlFilterInput,
}));

export type TableFilterBarProps = {
  draft: string;
  applied: string;
  columns: readonly TableColumn[];
  fontSize: number;
  onDraftChange: (draft: string) => void;
  onApply: (filter: string) => void;
  children: React.ReactNode;
};

export function TableFilterBar({
  draft,
  applied,
  columns,
  fontSize,
  onDraftChange,
  onApply,
  children,
}: TableFilterBarProps): React.JSX.Element {
  const completions = useMemo(
    () =>
      columns.map((column) => ({
        name: column.name,
        insertText: column.ident,
        detail: column.dataType,
      })),
    [columns],
  );

  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b pr-1.5 pl-3">
      <span className="flex items-center gap-2 font-mono text-xs font-medium text-muted-foreground select-none">
        <FilterIcon className="size-4" />
        WHERE
      </span>
      <Suspense fallback={<div className="flex-1" />}>
        <SqlFilterInput
          className="ml-2 flex-1"
          aria-label="Filter rows"
          placeholder="id = 12 AND status = 'paid'"
          height={35}
          fontSize={fontSize}
          value={draft}
          columns={completions}
          onChange={onDraftChange}
          onSubmit={onApply}
        />
      </Suspense>
      {draft.trim() !== applied && (
        <span className="flex shrink-0 items-center gap-1.5 px-1 text-xs text-muted-foreground">
          <Shortcut keys={["enter"]} />
          <span className="max-lg:hidden">to apply</span>
        </span>
      )}
      <TooltipIconButton
        label="Clear Filter"
        size="icon-xs"
        className="text-muted-foreground"
        disabled={draft === "" && applied === ""}
        onClick={() => {
          onDraftChange("");
          if (applied !== "") {
            onApply("");
          }
        }}
      >
        <XIcon />
      </TooltipIconButton>
      <Separator
        orientation="vertical"
        className="mx-1 data-vertical:h-4 data-vertical:self-center"
      />
      {children}
    </div>
  );
}
