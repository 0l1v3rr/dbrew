import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";

export type OptionalContextMenuProps = {
  trigger: React.ReactElement;
  menu?: React.ReactNode;
};

export function OptionalContextMenu({
  trigger,
  menu,
}: OptionalContextMenuProps): React.JSX.Element {
  if (!menu) {
    return trigger;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger render={trigger} />
      <ContextMenuContent className="min-w-48">{menu}</ContextMenuContent>
    </ContextMenu>
  );
}
