export function ProductionBanner(): React.JSX.Element {
  return (
    <div className="flex h-7 shrink-0 items-center justify-center bg-destructive/10 px-2 text-xs font-medium text-destructive">
      <span className="truncate">Production: changes affect real data</span>
    </div>
  );
}
