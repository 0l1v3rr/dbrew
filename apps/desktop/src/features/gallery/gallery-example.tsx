import { cn } from "@/lib/utils.ts";

export type GalleryExampleProps = {
  title: string;
  description?: string;
  className?: string;
  children: React.ReactNode;
};

export function GalleryExample({
  title,
  description,
  className,
  children,
}: GalleryExampleProps): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-medium">{title}</h3>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <div className={cn("flex-1 rounded-xl border bg-card/40 p-5", className)}>{children}</div>
    </div>
  );
}
