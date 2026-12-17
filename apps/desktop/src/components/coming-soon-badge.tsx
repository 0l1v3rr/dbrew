import { Badge } from "@/components/ui/badge.tsx";
import { cn } from "@/lib/utils.ts";

export type ComingSoonBadgeProps = {
  className?: string;
};

export function ComingSoonBadge({ className }: ComingSoonBadgeProps): React.JSX.Element {
  return (
    <Badge variant="secondary" className={cn("h-4 px-1.5 text-[10px]", className)}>
      Coming Soon
    </Badge>
  );
}
