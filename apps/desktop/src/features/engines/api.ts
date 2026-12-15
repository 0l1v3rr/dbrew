import { isTauri } from "@tauri-apps/api/core";
import { commands, type EngineInfo } from "@/bindings.gen.ts";

export async function listEngines(): Promise<EngineInfo[]> {
  if (!isTauri()) {
    return [];
  }

  return commands.listEngines();
}
