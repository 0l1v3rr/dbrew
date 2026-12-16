import type { Environment } from "@/bindings.gen.ts";
import { environmentDotColors } from "@/components/environment-colors.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { cn } from "@/lib/utils.ts";

export type EnvironmentKind = Environment;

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
      <span aria-hidden className={cn("size-1.5 rounded-full", environmentDotColors[kind])} />
      {label}
    </Badge>
  );
}
