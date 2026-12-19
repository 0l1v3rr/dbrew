import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { ChangeList } from "@/features/whats-new/change-list.tsx";
import type { Change, Release } from "@/features/whats-new/changelog.ts";

export type ReleaseNotesProps = {
  releases: Release[];
  unreleased?: Change[];
};

export function ReleaseNotes({ releases, unreleased = [] }: ReleaseNotesProps): React.JSX.Element {
  const pages = unreleased.length > 0 ? [null, ...releases] : releases;
  const [index, setIndex] = useState(0);
  const page = pages[index] ?? null;

  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <div className="flex items-center gap-2">
        {page ? (
          <>
            <Badge variant="secondary" className="font-mono">
              {page.version}
            </Badge>
            <span className="truncate text-sm font-medium">{page.title}</span>
          </>
        ) : (
          <>
            <Badge variant="outline">Unreleased</Badge>
            <span className="truncate text-sm text-muted-foreground">
              Coming in the next version
            </span>
          </>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1 pl-2">
          {page && (
            <time className="mr-2 text-xs text-muted-foreground" dateTime={page.date}>
              {page.date}
            </time>
          )}
          <TooltipIconButton
            label="Newer Version"
            size="icon-xs"
            className="text-muted-foreground"
            disabled={index === 0}
            onClick={() => {
              setIndex(index - 1);
            }}
          >
            <ChevronLeftIcon />
          </TooltipIconButton>
          <span className="text-xs text-muted-foreground tabular-nums">
            {index + 1} of {pages.length}
          </span>
          <TooltipIconButton
            label="Older Version"
            size="icon-xs"
            className="text-muted-foreground"
            disabled={index === pages.length - 1}
            onClick={() => {
              setIndex(index + 1);
            }}
          >
            <ChevronRightIcon />
          </TooltipIconButton>
        </div>
      </div>
      <ChangeList changes={page ? page.changes : unreleased} />
    </div>
  );
}
