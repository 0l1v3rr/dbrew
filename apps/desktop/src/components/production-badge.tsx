import { ShieldAlertIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip.tsx";

export type ProductionBadgeProps = {
  className?: string;
};

export function ProductionBadge({ className }: ProductionBadgeProps): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger render={<Badge variant="destructive" className={className} />}>
        <ShieldAlertIcon data-icon="inline-start" />
        <span className="@max-2xl:hidden">Production</span>
      </TooltipTrigger>
      <TooltipContent>Production: changes affect real data.</TooltipContent>
    </Tooltip>
  );
}
