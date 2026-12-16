import { useSyncExternalStore } from "react";
import type { Theme } from "@/bindings.gen.ts";
import { getTheme, setTheme, subscribeTheme } from "@/features/settings/theme-store.ts";

export function useTheme(): [Theme, (theme: Theme) => void] {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);
  return [theme, setTheme];
}
