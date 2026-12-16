import type { EngineInfo } from "@/bindings.gen.ts";
import { engines } from "@/engines.gen.ts";

export function useEngines(): EngineInfo[] {
  return engines;
}
