import { useEffect, useState } from "react";
import type { EngineInfo } from "@/bindings.gen.ts";
import { EngineIcon } from "@/components/engine-icon.tsx";
import { listEngines } from "@/features/engines/api.ts";

export function EngineList(): React.JSX.Element {
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listEngines()
      .then(setEngines)
      .catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : String(cause));
      });
  }, []);

  if (error) {
    return <p className="text-sm text-destructive">Could not load engines: {error}</p>;
  }

  if (engines.length === 0) {
    return <p className="text-sm text-muted-foreground">Open the desktop app to load engines.</p>;
  }

  return (
    <ul className="flex flex-wrap gap-2">
      {engines.map((engine) => (
        <li
          key={engine.id}
          className="flex items-center gap-2 rounded-md border bg-card py-1.5 pr-3 pl-1.5 text-sm text-card-foreground"
        >
          <EngineIcon engine={engine.id} size="sm" />
          {engine.label}
        </li>
      ))}
    </ul>
  );
}
