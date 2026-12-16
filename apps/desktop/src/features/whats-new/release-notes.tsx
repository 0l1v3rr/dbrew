import { Badge } from "@/components/ui/badge.tsx";
import { type Change, changeLabels, type Release } from "@/features/whats-new/changelog.ts";
import { cn } from "@/lib/utils.ts";

const dotColors: Record<Change["type"], string> = {
  added: "bg-success",
  changed: "bg-primary",
  fixed: "bg-warning",
  removed: "bg-destructive",
  security: "bg-destructive",
};

function ChangeList({ changes }: { changes: Change[] }): React.JSX.Element {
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

export type ReleaseNotesProps = {
  releases: Release[];
  unreleased?: Change[];
};

export function ReleaseNotes({ releases, unreleased = [] }: ReleaseNotesProps): React.JSX.Element {
  return (
    <ol className="flex flex-col">
      {unreleased.length > 0 && (
        <li className="flex flex-col gap-3 border-b px-4 py-4">
          <div className="flex items-center gap-2">
            <Badge variant="outline">Unreleased</Badge>
            <span className="text-sm text-muted-foreground">Coming in the next version</span>
          </div>
          <ChangeList changes={unreleased} />
        </li>
      )}
      {releases.map((release) => (
        <li
          key={release.version}
          className="flex flex-col gap-3 border-b px-4 py-4 last:border-b-0"
        >
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="font-mono">
              {release.version}
            </Badge>
            <span className="text-sm font-medium">{release.title}</span>
            <time className="ml-auto text-xs text-muted-foreground" dateTime={release.date}>
              {release.date}
            </time>
          </div>
          <ChangeList changes={release.changes} />
        </li>
      ))}
    </ol>
  );
}
