import type { Engine, Environment } from "@/bindings.gen.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { EnvironmentBadge } from "@/components/environment-badge.tsx";
import { cn } from "@/lib/utils.ts";

export type ConnectionSummaryProps = {
  engine: Engine;
  name: string;
  host: string;
  environment?: Environment;
  status?: "connected" | "failed";
  className?: string;
};

const statusDots = {
  connected: { label: "Connected", className: "bg-success" },
  failed: { label: "Connection failed", className: "bg-destructive" },
};

export function ConnectionSummary({
  engine,
  name,
  host,
  environment,
  status,
  className,
}: ConnectionSummaryProps): React.JSX.Element {
  const dot = status && statusDots[status];

  return (
    <span className={cn("flex min-w-0 flex-1 items-center gap-2", className)}>
      <EngineIcon engine={engine} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium">{name}</span>
          {environment && (
            <EnvironmentBadge
              environment={environment}
              className="ml-auto h-4.5 shrink-0 px-1.5 text-[11px]"
            />
          )}
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          {dot && (
            <span
              role="img"
              aria-label={dot.label}
              className={cn("size-1.5 shrink-0 rounded-full", dot.className)}
            />
          )}
          <span className="truncate text-left font-mono text-[11px] text-muted-foreground">
            {host}
          </span>
        </span>
      </span>
    </span>
  );
}
