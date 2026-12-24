import { EraserIcon, RotateCwIcon, Trash2Icon } from "lucide-react";
import { ReadOnlyBadge } from "@/components/read-only-badge.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import type { RelationSummary } from "@/features/structure/api.ts";

export type StructureToolbarProps = {
  /** What Truncate and Drop act on: the selected relations, or the table the tab is on. */
  targets: readonly RelationSummary[];
  /** The user may change nothing here. */
  readOnly: boolean;
  loading: boolean;
  onTruncate: () => void;
  onDrop: () => void;
  onReload: () => void;
  children: React.ReactNode;
};

function named(targets: readonly RelationSummary[]): string {
  const [only] = targets;
  if (targets.length === 1 && only !== undefined) {
    return only.name;
  }
  return targets.length === 0 ? "" : `${String(targets.length)} Selected`;
}

export function StructureToolbar({
  targets,
  readOnly,
  loading,
  onTruncate,
  onDrop,
  onReload,
  children,
}: StructureToolbarProps): React.JSX.Element {
  const some = targets.length > 0;
  const name = named(targets);

  return (
    <div className="@container flex h-9 shrink-0 items-center gap-1 border-b px-1.5">
      {children}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {readOnly && (
          <ReadOnlyBadge
            reason="This database user may not change the tables of this schema."
            className="mr-1"
          />
        )}
        <TooltipIconButton
          label={some ? `Truncate ${name}` : "Truncate"}
          size="xs"
          disabled={!some || targets.some((target) => !target.canTruncate)}
          onClick={onTruncate}
        >
          <EraserIcon data-icon="inline-start" />
          <span className="@max-2xl:hidden">Truncate</span>
        </TooltipIconButton>
        <TooltipIconButton
          label={some ? `Drop ${name}` : "Drop"}
          size="xs"
          disabled={!some || targets.some((target) => !target.canDrop)}
          onClick={onDrop}
        >
          <Trash2Icon data-icon="inline-start" />
          <span className="@max-2xl:hidden">Drop</span>
        </TooltipIconButton>
        <Separator
          orientation="vertical"
          className="mx-1 data-vertical:h-4 data-vertical:self-center"
        />
        <TooltipIconButton label="Reload" size="icon-xs" disabled={loading} onClick={onReload}>
          {loading ? <Spinner /> : <RotateCwIcon />}
        </TooltipIconButton>
      </div>
    </div>
  );
}
