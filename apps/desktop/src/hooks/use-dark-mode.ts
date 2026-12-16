import { useSyncExternalStore } from "react";
import { isDarkTheme, subscribeTheme } from "@/lib/theme-tokens.ts";

export function useDarkMode(): boolean {
  return useSyncExternalStore(subscribeTheme, isDarkTheme);
}
