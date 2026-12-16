import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { commands, type Theme } from "@/bindings.gen.ts";

export async function loadTheme(): Promise<Theme> {
  if (!isTauri()) {
    return "dark";
  }

  return commands.getTheme();
}

export async function saveTheme(theme: Theme): Promise<void> {
  if (!isTauri()) {
    return;
  }

  await commands.setTheme(theme);
}

export async function openExternal(url: string): Promise<void> {
  if (!isTauri()) {
    window.open(url, "_blank", "noreferrer");
    return;
  }

  await openUrl(url);
}
