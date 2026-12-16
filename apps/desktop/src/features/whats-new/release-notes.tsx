import { Badge } from "@/components/ui/badge.tsx";
import { ChangeList } from "@/features/whats-new/change-list.tsx";
import type { Change, Release } from "@/features/whats-new/changelog.ts";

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
