import type { Change, Release } from "@/features/whats-new/changelog.ts";

const changeLabels: Record<Change["type"], string> = {
  added: "Added",
  changed: "Changed",
  fixed: "Fixed",
  removed: "Removed",
  security: "Security",
};

export type WhatsNewProps = {
  release: Release;
};

export function WhatsNew({ release }: WhatsNewProps): React.JSX.Element {
  return (
    <section className="rounded-xl border bg-card p-5 text-card-foreground">
      <header className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="font-medium">What's New in {release.version}</h2>
        <time className="text-xs text-muted-foreground" dateTime={release.date}>
          {release.date}
        </time>
      </header>
      <p className="mb-3 text-sm text-muted-foreground">{release.title}</p>
      <ul className="space-y-1.5 text-sm">
        {release.changes.map((change) => (
          <li key={change.text} className="flex gap-2">
            <span className="w-16 shrink-0 font-medium text-muted-foreground">
              {changeLabels[change.type]}
            </span>
            <span>{change.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
