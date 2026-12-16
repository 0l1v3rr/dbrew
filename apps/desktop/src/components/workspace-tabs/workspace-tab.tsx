import { XIcon } from "lucide-react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { cn } from "@/lib/utils.ts";

export type WorkspaceTabData = {
  id: string;
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  dirty?: boolean;
};

export type WorkspaceTabProps = {
  tab: WorkspaceTabData;
  active: boolean;
  onActivate: () => void;
  onClose: () => void;
  contextMenu?: React.ReactNode;
};

export function WorkspaceTab({
  tab,
  active,
  onActivate,
  onClose,
  contextMenu,
}: WorkspaceTabProps): React.JSX.Element {
  const Icon = tab.icon;

  const tabElement = (
    <div
      onContextMenu={onActivate}
      className={cn(
        "group/tab relative flex h-full shrink-0 items-center border-r text-sm text-muted-foreground hover:bg-accent/40 hover:text-foreground",
        active &&
          "bg-background text-foreground after:absolute after:inset-x-0 after:top-0 after:h-0.5 after:bg-primary hover:bg-background",
      )}
    >
      <button
        type="button"
        role="tab"
        aria-selected={active}
        onClick={onActivate}
        onAuxClick={(event) => {
          if (event.button === 1) {
            onClose();
          }
        }}
        className="flex h-full max-w-56 items-center gap-2 pr-1 pl-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
      >
        {Icon && <Icon className="size-3.5 shrink-0" />}
        <span className="truncate">{tab.title}</span>
      </button>
      <button
        type="button"
        aria-label={`Close ${tab.title}`}
        onClick={onClose}
        className="group/close mr-1.5 flex size-5 items-center justify-center rounded-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {tab.dirty && (
          <span className="size-2 rounded-full bg-foreground/60 group-hover/close:hidden" />
        )}
        <XIcon
          className={cn(
            "size-3.5",
            tab.dirty ? "hidden group-hover/close:block" : "invisible group-hover/tab:visible",
            active && !tab.dirty && "visible",
          )}
        />
      </button>
    </div>
  );

  if (!contextMenu) {
    return tabElement;
  }

  return (
    <ContextMenu>
      <ContextMenuTrigger render={tabElement} />
      <ContextMenuContent className="min-w-48">{contextMenu}</ContextMenuContent>
    </ContextMenu>
  );
}
