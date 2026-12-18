import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  commands,
  type Preferences_Serialize,
  type SavedTab_Serialize,
  type SavedTabs_Serialize,
  type Theme,
} from "@/bindings.gen.ts";

export type SavedTab = SavedTab_Serialize;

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

export async function loadReconnect(): Promise<boolean> {
  return isTauri() ? commands.getReconnect() : false;
}

export async function saveReconnect(reconnect: boolean): Promise<void> {
  if (isTauri()) {
    await commands.setReconnect(reconnect);
  }
}

export async function openExternal(url: string): Promise<void> {
  if (!isTauri()) {
    window.open(url, "_blank", "noreferrer");
    return;
  }

  await openUrl(url);
}

export const defaultPreferences: Preferences_Serialize = {
  restoreTabs: true,
  rowLimit: 500,
  fontSize: 13,
  lineNumbers: true,
  checkForUpdates: true,
};

export async function loadPreferences(): Promise<Preferences_Serialize> {
  return isTauri() ? commands.getPreferences() : defaultPreferences;
}

export async function savePreferences(preferences: Preferences_Serialize): Promise<void> {
  if (isTauri()) {
    await commands.setPreferences(preferences);
  }
}

export async function loadTabsToRestore(): Promise<SavedTabs_Serialize> {
  return isTauri() ? commands.tabsToRestore() : { tabs: [], activeId: null };
}

export async function saveTabs(tabs: SavedTabs_Serialize): Promise<void> {
  if (isTauri()) {
    await commands.setTabs(tabs);
  }
}
