import { isTauri } from "@tauri-apps/api/core";
import { homeDir, join } from "@tauri-apps/api/path";
import { open } from "@tauri-apps/plugin-dialog";

export async function pickFile(title: string, homeFolder?: string): Promise<string | null> {
  if (!isTauri()) {
    return null;
  }

  const defaultPath = homeFolder ? await join(await homeDir(), homeFolder) : undefined;
  return open({ title, defaultPath, multiple: false, directory: false });
}
