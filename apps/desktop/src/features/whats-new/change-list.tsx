import { type Change, changeLabels } from "@/features/whats-new/changelog.ts";
import { cn } from "@/lib/utils.ts";

const dotColors: Record<Change["type"], string> = {
  added: "bg-success",
  changed: "bg-primary",
  fixed: "bg-warning",
  removed: "bg-destructive",
  security: "bg-destructive",
};

export type ChangeListProps = {
  changes: Change[];
};

export function ChangeList({ changes }: ChangeListProps): React.JSX.Element {
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {changes.map((change) => (
        <li key={change.text} className="flex items-baseline gap-3">
          <span className="flex w-20 shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <span aria-hidden className={cn("size-1.5 rounded-full", dotColors[change.type])} />
            {changeLabels[change.type]}
          </span>
          <span>{change.text}</span>
        </li>
      ))}
    </ul>
  );
}
