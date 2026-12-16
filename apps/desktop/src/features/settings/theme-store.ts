import { z } from "zod";
import type { Theme } from "@/bindings.gen.ts";
import { toast } from "@/components/ui/toast.tsx";
import { loadTheme, saveTheme } from "@/features/settings/api.ts";

export const themeSchema = z.enum(["light", "dark", "system"]) satisfies z.ZodType<Theme>;

const listeners = new Set<() => void>();
let current: Theme = "dark";

function applyTheme(): void {
  const dark =
    current === "dark" ||
    (current === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export async function initTheme(): Promise<void> {
  current = await loadTheme().catch((): Theme => "dark");
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
  applyTheme();
}

export function getTheme(): Theme {
  return current;
}

export function setTheme(theme: Theme): void {
  current = theme;
  applyTheme();
  listeners.forEach((listener) => {
    listener();
  });
  saveTheme(theme).catch(() => {
    toast.add({ title: "Could not save the theme", type: "error" });
  });
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
