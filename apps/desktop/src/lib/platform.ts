import { isTauri } from "@tauri-apps/api/core";

export const isMac = navigator.userAgent.includes("Mac");

export const hasWindowControlsOverlay = isMac && isTauri();
