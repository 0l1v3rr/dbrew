import { CopyIcon, LockIcon } from "lucide-react";
import { lazy, Suspense } from "react";
import type { Property } from "@/bindings.gen.ts";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { SectionEmpty } from "@/features/structure/section-empty.tsx";
import { copyText } from "@/lib/copy-text.ts";

const CodeViewer = lazy(async () => ({
  default: (await import("@/components/sql-editor/code-viewer.tsx")).CodeViewer,
}));

export type SourceViewProps = {
  name: string;
  badge: React.ReactNode;
  comment: string | null;
  facts: readonly Property[];
  /** Null when the database does not show it to this user. */
  source: string | null;
  /** What it is, in one line under the name. */
  children: React.ReactNode;
};

/** What a function or trigger is, over the statement that creates it. */
export function SourceView({
  name,
  badge,
  comment,
  facts,
  source,
  children,
}: SourceViewProps): React.JSX.Element {
  return (
    <article aria-label={name} className="flex h-full min-w-0 flex-col">
      <header className="flex shrink-0 flex-col gap-2.5 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <h3 className="truncate font-mono text-[15px] font-semibold">{name}</h3>
          {badge}
          <Button
            size="xs"
            variant="outline"
            className="ml-auto"
            disabled={source === null}
            onClick={() => {
              void copyText(source ?? "", `the source of ${name}`);
            }}
          >
            <CopyIcon data-icon="inline-start" />
            Copy Source
          </Button>
        </div>
        {children}
        {comment !== null && <p className="text-[13px] text-muted-foreground">{comment}</p>}
        {facts.length > 0 && (
          <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
            {facts.map((fact) => (
              <div key={fact.label} className="flex gap-1.5">
                <dt className="text-muted-foreground">{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </header>
      {source === null ? (
        <SectionEmpty
          icon={<LockIcon />}
          title="No Source"
          description="The database does not show the source to this user."
        />
      ) : (
        <div className="min-h-0 flex-1 border-t">
          <Suspense fallback={<Skeleton className="size-full rounded-none" />}>
            <CodeViewer
              key={name}
              fill
              value={source}
              language="sql"
              aria-label={`Source of ${name}`}
            />
          </Suspense>
        </div>
      )}
    </article>
  );
}
