import { CheckIcon, FileCodeIcon, Undo2Icon } from "lucide-react";
import type { ShortcutKey } from "@/components/shortcut.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";

export type PendingActionsProps = {
  count: number;
  /** What the first button does: "Save", or "Review" where the SQL comes first. */
  action: string;
  shortcut?: ShortcutKey[];
  busy?: boolean;
  onAction: () => void;
  /** Shows the SQL first, where the first button does not. */
  onReview?: () => void;
  onCancel: () => void;
};

/**
 * Save and Cancel for changes that wait, with their number. Every bottom bar with pending changes
 * uses it, inside an element that is a `@container`.
 */
export function PendingActions({
  count,
  action,
  shortcut,
  busy = false,
  onAction,
  onReview,
  onCancel,
}: PendingActionsProps): React.JSX.Element {
  const disabled = count === 0 || busy;

  return (
    <>
      <TooltipIconButton
        label={`${action} Changes`}
        shortcut={shortcut}
        size="xs"
        variant={count > 0 ? "default" : "ghost"}
        disabled={disabled}
        onClick={onAction}
      >
        {busy ? <Spinner data-icon="inline-start" /> : <CheckIcon data-icon="inline-start" />}
        <span className="@max-2xl:hidden">{action}</span>
      </TooltipIconButton>
      {onReview && (
        <TooltipIconButton
          label="Review SQL"
          description="Shows the statements that Save will run."
          size="xs"
          disabled={disabled}
          onClick={onReview}
        >
          <FileCodeIcon data-icon="inline-start" />
          <span className="@max-2xl:hidden">SQL</span>
        </TooltipIconButton>
      )}
      <TooltipIconButton
        label="Cancel Changes"
        size="xs"
        className="hover:text-destructive"
        disabled={disabled}
        onClick={onCancel}
      >
        <Undo2Icon data-icon="inline-start" />
        <span className="@max-2xl:hidden">Cancel</span>
      </TooltipIconButton>
      {count > 0 && (
        <span className="px-1.5 font-medium whitespace-nowrap text-warning">
          {count.toLocaleString()} <span className="@max-2xl:hidden">pending</span>
        </span>
      )}
    </>
  );
}
