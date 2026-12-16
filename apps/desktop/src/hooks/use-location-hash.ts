import { useSyncExternalStore } from "react";

function subscribe(listener: () => void): () => void {
  window.addEventListener("hashchange", listener);
  return () => {
    window.removeEventListener("hashchange", listener);
  };
}

export function useLocationHash(): string {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}
