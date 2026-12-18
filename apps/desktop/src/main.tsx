import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "@/app/app.tsx";
import "@/styles/globals.css";
import { initPreferences } from "@/features/settings/preferences-store.ts";
import { initTheme } from "@/features/settings/theme-store.ts";
import { logUncaughtErrors } from "@/features/diagnostics/api.ts";

logUncaughtErrors();

await Promise.all([initTheme(), initPreferences()]);

const root = document.getElementById("root");

if (!root) {
  throw new Error("Root element #root not found");
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
