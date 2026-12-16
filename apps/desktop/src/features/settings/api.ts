import { isTauri } from "@tauri-apps/api/core";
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
