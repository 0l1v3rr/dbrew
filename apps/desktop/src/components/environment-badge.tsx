import type { Environment } from "@/bindings.gen.ts";
import { environmentDetails } from "@/components/environment.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { cn } from "@/lib/utils.ts";

export type EnvironmentBadgeProps = {
  environment: Environment;
  className?: string;
};

export function EnvironmentBadge({
  environment,
  className,
}: EnvironmentBadgeProps): React.JSX.Element {
  const details = environmentDetails[environment];
  return (
    <Badge variant={environment === "production" ? "destructive" : "outline"} className={className}>
      <span aria-hidden className={cn("size-1.5 rounded-full", details.dot)} />
      {details.shortLabel}
    </Badge>
  );
}
