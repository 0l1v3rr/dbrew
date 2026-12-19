import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { cn } from "@/lib/utils.ts";

export type OptionalContextMenuProps = {
  trigger: React.ReactElement;
  menu?: React.ReactNode;
  className?: string;
};

export function OptionalContextMenu({
  trigger,
  menu,
  className,
}: OptionalContextMenuProps): React.JSX.Element {
  if (!menu) {
    return trigger;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger render={trigger} />
      <ContextMenuContent className={cn("min-w-48", className)}>{menu}</ContextMenuContent>
    </ContextMenu>
  );
}
