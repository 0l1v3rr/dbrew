import type { Theme } from "@/bindings.gen.ts";
import { cn } from "@/lib/utils.ts";

function PreviewScreen({ className }: { className?: string }): React.JSX.Element {
  return (
    <div aria-hidden className={cn("absolute inset-0 flex bg-background", className)}>
      <div className="flex w-1/4 flex-col gap-1.5 border-r bg-sidebar p-2">
        <div className="h-2 w-2/3 rounded-full bg-primary/70" />
        <div className="mt-1 h-1.5 rounded-full bg-muted-foreground/30" />
        <div className="h-1.5 rounded-full bg-muted-foreground/20" />
        <div className="h-1.5 w-3/4 rounded-full bg-muted-foreground/20" />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2">
        <div className="flex gap-1">
          <div className="h-2.5 w-1/4 rounded-sm bg-muted" />
          <div className="h-2.5 w-1/5 rounded-sm bg-muted/60" />
        </div>
        <div className="h-1.5 w-full rounded-full bg-muted-foreground/20" />
        <div className="h-1.5 w-5/6 rounded-full bg-muted-foreground/20" />
        <div className="h-1.5 w-2/3 rounded-full bg-muted-foreground/20" />
        <div className="mt-auto flex items-center justify-end gap-1">
          <div className="h-2.5 w-1/3 rounded-sm bg-muted" />
          <div className="size-2.5 rounded-full bg-primary" />
        </div>
      </div>
    </div>
  );
}

export type ThemePreviewProps = {
  theme: Theme;
};

export function ThemePreview({ theme }: ThemePreviewProps): React.JSX.Element {
  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-md border">
      {theme !== "dark" && <PreviewScreen className="light" />}
      {theme !== "light" && (
        <PreviewScreen
          className={cn("dark", theme === "system" && "[clip-path:inset(0_0_0_50%)]")}
        />
      )}
    </div>
  );
}
