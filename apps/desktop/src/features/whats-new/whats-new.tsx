import { ChangeList } from "@/features/whats-new/change-list.tsx";
import type { Release } from "@/features/whats-new/changelog.ts";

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
      <ChangeList changes={release.changes} />
    </section>
  );
}
