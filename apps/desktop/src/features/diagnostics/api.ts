import { isTauri } from "@tauri-apps/api/core";
import { error, warn } from "@tauri-apps/plugin-log";
import { commands } from "@/bindings.gen.ts";

export function logWarning(message: string): void {
  if (isTauri()) {
    void warn(message);
  }
}

/** Uncaught errors of the UI go to the log file, so Copy Diagnostics has them. */
export function logUncaughtErrors(): void {
  if (!isTauri()) {
    return;
  }
  window.addEventListener("error", (event) => {
    void error(`${event.message} at ${event.filename}:${String(event.lineno)}`);
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason: unknown = event.reason;
    void error(
      `Unhandled rejection: ${reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)}`,
    );
  });
}

export async function loadDiagnostics(): Promise<string> {
  if (!isTauri()) {
    return `DBrew in the browser\n${navigator.userAgent}`;
  }
  const { version, os, arch, log } = await commands.getDiagnostics();
  return `DBrew ${version} on ${os} ${arch}\n\nLog:\n${log || "(empty)"}`;
}
