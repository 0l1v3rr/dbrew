import { EllipsisIcon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { cn } from "@/lib/utils.ts";

export type RowActionsMenuProps = {
  label: string;
  children: React.ReactNode;
  className?: string;
  /** The side of the button the menu lines up with. */
  align?: "start" | "end";
};

function stop(event: React.SyntheticEvent): void {
  event.stopPropagation();
}

export function RowActionsMenu({
  label,
  children,
  className,
  align = "end",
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
      <DropdownMenuContent align={align} className="min-w-48">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
