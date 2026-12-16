import { getCurrentWindow } from "@tauri-apps/api/window";
import { useSyncExternalStore } from "react";
import { hasWindowControlsOverlay } from "@/lib/platform.ts";

let fullscreen = false;

function subscribe(listener: () => void): () => void {
  if (!hasWindowControlsOverlay) {
    return () => undefined;
  }
  const appWindow = getCurrentWindow();
  function update(): void {
    appWindow
      .isFullscreen()
      .then((value) => {
        fullscreen = value;
        listener();
      })
      .catch(() => undefined);
  }
  update();
  const unlisten = appWindow.onResized(update);
  return () => {
    void unlisten.then((stop) => {
      stop();
    });
  };
}

export function useWindowControlsInset(): boolean {
  const isFullscreen = useSyncExternalStore(subscribe, () => fullscreen);
  return hasWindowControlsOverlay && !isFullscreen;
}
