import { EllipsisIcon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { sidebarMenuText } from "@/lib/sidebar-menu.ts";
import { cn } from "@/lib/utils.ts";

export type RowActionsMenuProps = {
  label: string;
  children: React.ReactNode;
  className?: string;
};

function stop(event: React.SyntheticEvent): void {
  event.stopPropagation();
}

export function RowActionsMenu({
  label,
  children,
  className,
}: RowActionsMenuProps): React.JSX.Element {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={label}
            onClick={stop}
            onDoubleClick={stop}
            className={cn(
              "shrink-0 text-muted-foreground opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100",
              className,
            )}
          />
        }
      >
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn("min-w-48", sidebarMenuText)}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
