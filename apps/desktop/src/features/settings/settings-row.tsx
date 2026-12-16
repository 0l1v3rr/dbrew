import { cn } from "@/lib/utils.ts";

export type SettingsRowProps = {
  title: string;
  description?: React.ReactNode;
  stacked?: boolean;
  children?: React.ReactNode;
};

export function SettingsRow({
  title,
  description,
  stacked = false,
  children,
}: SettingsRowProps): React.JSX.Element {
  return (
    <div
      className={cn("flex gap-4 px-4 py-3", stacked ? "flex-col" : "items-center justify-between")}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-medium">{title}</span>
        {description && <span className="text-xs text-muted-foreground">{description}</span>}
      </div>
      {children && (
        <div
          className={cn(
            "flex items-center gap-2 [&_[data-slot=button]]:gap-1.5 [&_svg[data-icon]]:text-muted-foreground",
            stacked ? "w-full" : "shrink-0",
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}
