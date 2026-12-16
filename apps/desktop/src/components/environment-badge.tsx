import { Badge } from "@/components/ui/badge.tsx";
import { cn } from "@/lib/utils.ts";

export type EnvironmentKind = "development" | "testing" | "production";

const dotColors: Record<EnvironmentKind, string> = {
  development: "bg-success",
  testing: "bg-warning",
  production: "bg-destructive",
};

export type EnvironmentBadgeProps = {
  kind: EnvironmentKind;
  label: string;
  className?: string;
};

export function EnvironmentBadge({
  kind,
  label,
  className,
}: EnvironmentBadgeProps): React.JSX.Element {
  return (
    <Badge variant={kind === "production" ? "destructive" : "outline"} className={className}>
      <span aria-hidden className={cn("size-1.5 rounded-full", dotColors[kind])} />
      {label}
    </Badge>
  );
}
