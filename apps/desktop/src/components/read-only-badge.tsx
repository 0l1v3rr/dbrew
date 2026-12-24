import { LockIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";

export type ReadOnlyBadgeProps = {
  reason: string;
  className?: string;
};

export function ReadOnlyBadge({ reason, className }: ReadOnlyBadgeProps): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger render={<Badge variant="outline" className={className} />}>
        <LockIcon data-icon="inline-start" className="text-warning" />
        <span className="@max-2xl:hidden">Read-Only</span>
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}
