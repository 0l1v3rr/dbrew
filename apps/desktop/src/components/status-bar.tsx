import { cn } from "@/lib/utils.ts";

export type StatusBarProps = {
  children: React.ReactNode;
  className?: string;
};

export function StatusBar({ children, className }: StatusBarProps): React.JSX.Element {
  return (
    <footer
      className={cn(
        "flex h-7 shrink-0 items-center gap-4 border-t bg-muted/30 px-3 text-xs text-muted-foreground tabular-nums",
        className,
      )}
    >
      {children}
    </footer>
  );
}
