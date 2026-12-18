import { isTauri } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";

export type { Update };

export function canUpdate(): boolean {
  return isTauri() && !import.meta.env.DEV;
}

export async function findUpdate(): Promise<Update | null> {
  return canUpdate() ? check() : null;
}

export async function installUpdate(update: Update): Promise<void> {
  await update.downloadAndInstall();
  await relaunch();
}
