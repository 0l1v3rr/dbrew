import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { WorkspaceTab, type WorkspaceTabData } from "@/components/workspace-tabs/workspace-tab.tsx";
import { cn } from "@/lib/utils.ts";

export type WorkspaceTabsProps = {
  tabs: WorkspaceTabData[];
  activeId: string | null;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onNew?: () => void;
  contextMenu?: (tab: WorkspaceTabData) => React.ReactNode;
  className?: string;
};

export function WorkspaceTabs({
  tabs,
  activeId,
  onActivate,
  onClose,
  onNew,
  contextMenu,
  className,
}: WorkspaceTabsProps): React.JSX.Element {
  return (
    <div className={cn("flex h-9 items-stretch border-b bg-muted/30", className)}>
      <div role="tablist" className="no-scrollbar flex min-w-0 items-stretch overflow-x-auto">
        {tabs.map((tab) => (
          <WorkspaceTab
            key={tab.id}
            tab={tab}
            active={tab.id === activeId}
            contextMenu={contextMenu?.(tab)}
            onActivate={() => {
              onActivate(tab.id);
            }}
            onClose={() => {
              onClose(tab.id);
            }}
          />
        ))}
      </div>
      {onNew && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="New Query"
          onClick={onNew}
          className="m-0.5 self-center"
        >
          <PlusIcon />
        </Button>
      )}
    </div>
  );
}
