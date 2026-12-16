import { hasWindowControlsOverlay } from "@/lib/platform.ts";
import { cn } from "@/lib/utils.ts";

export type WindowHeaderProps = {
  windowControls?: boolean;
  className?: string;
  children: React.ReactNode;
};

export function WindowHeader({
  windowControls = false,
  className,
  children,
}: WindowHeaderProps): React.JSX.Element {
  return (
    <header
      data-tauri-drag-region
      className={cn(
        "flex h-12 shrink-0 items-center gap-2 px-3 select-none [&_[data-drag-through]]:pointer-events-none",
        className,
        windowControls && hasWindowControlsOverlay && "pl-22 md:pl-22",
      )}
    >
      {children}
    </header>
  );
}
