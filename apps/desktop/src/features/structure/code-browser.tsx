import { PanelHandle } from "@/components/panel-handle.tsx";
import { ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { cn } from "@/lib/utils.ts";

export type CodeBrowserItem = {
  id: string;
  name: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  /** The text color of the icon. */
  color: string;
  /** It does nothing at the moment. */
  dimmed?: boolean;
};

export type CodeBrowserProps = {
  label: string;
  items: readonly CodeBrowserItem[];
  selectedId: string;
  onSelect: (id: string) => void;
  children: React.ReactNode;
};

/** A list of things with source code on the left, the one that is picked on the right. */
export function CodeBrowser({
  label,
  items,
  selectedId,
  onSelect,
  children,
}: CodeBrowserProps): React.JSX.Element {
  return (
    <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1 border-t">
      <ResizablePanel defaultSize={280} minSize={180} maxSize={480}>
        <ScrollArea className="h-full">
          <ul aria-label={label} className="flex flex-col gap-0.5 p-1.5">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={item.id === selectedId}
                  onClick={() => {
                    onSelect(item.id);
                  }}
                  className={cn(
                    "flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/50",
                    item.id === selectedId && "bg-accent hover:bg-accent",
                    item.dimmed && "opacity-60",
                  )}
                >
                  <item.icon className={cn("mt-0.5 size-3.5 shrink-0", item.color)} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-mono text-[13px]">{item.name}</span>
                    <span className="truncate text-[11px] text-muted-foreground">{item.hint}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </ScrollArea>
      </ResizablePanel>
      <PanelHandle />
      <ResizablePanel minSize={280}>{children}</ResizablePanel>
    </ResizablePanelGroup>
  );
}
