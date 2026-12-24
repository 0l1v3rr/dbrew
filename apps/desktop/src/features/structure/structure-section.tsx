export type StructureSectionProps = {
  title: string;
  count: number;
  /** What the card says when there is nothing to list. */
  empty: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
};

export function StructureSection({
  title,
  count,
  empty,
  actions,
  children,
}: StructureSectionProps): React.JSX.Element {
  return (
    <section aria-label={title} className="flex flex-col gap-1.5">
      <div className="flex h-7 items-center gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
        <div className="ml-auto flex items-center gap-1">{actions}</div>
      </div>
      <div className="overflow-hidden rounded-lg border">
        {count === 0 ? (
          <p className="px-3 py-2 text-[13px] text-muted-foreground">{empty}</p>
        ) : (
          children
        )}
      </div>
    </section>
  );
}
