import { ComingSoonBadge } from "@/components/coming-soon-badge.tsx";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { engines } from "@/engines.gen.ts";

export function EngineList(): React.JSX.Element {
  return (
    <ul className="flex flex-wrap gap-2">
      {engines.map((engine) => (
        <li
          key={engine.id}
          className="flex items-center gap-2 rounded-md border bg-card py-1.5 pr-3 pl-1.5 text-sm text-card-foreground"
        >
          <EngineIcon engine={engine.id} size="sm" />
          {engine.label}
          {engine.comingSoon && <ComingSoonBadge />}
        </li>
      ))}
    </ul>
  );
}
