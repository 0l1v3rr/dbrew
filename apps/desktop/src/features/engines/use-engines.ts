import { useEffect, useState } from "react";
import type { EngineInfo } from "@/bindings.gen.ts";
import { listEngines } from "@/features/engines/api.ts";

export function useEngines(): EngineInfo[] {
  const [engines, setEngines] = useState<EngineInfo[]>([]);

  useEffect(() => {
    listEngines()
      .then(setEngines)
      .catch(() => {
        setEngines([]);
      });
  }, []);

  return engines;
}
