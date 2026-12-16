import type { Project } from "@/features/connections/types.ts";
import { cn } from "@/lib/utils.ts";

export type ProjectIconProps = {
  project: Project;
  className?: string;
};

export function ProjectIcon({ project, className }: ProjectIconProps): React.JSX.Element {
  if (project.icon) {
    return (
      <img
        src={project.icon}
        alt=""
        draggable={false}
        className={cn("size-4 shrink-0 rounded-sm object-contain", className)}
      />
    );
  }

  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-sm bg-muted text-[10px] font-semibold text-muted-foreground uppercase",
        className,
      )}
    >
      {project.name.trim().charAt(0) || "?"}
    </span>
  );
}
