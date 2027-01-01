import type { Update } from "@/features/updates/api.ts";

export type UpdateState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "available"; update: Update }
  | { kind: "installing"; update: Update };

const listeners = new Set<() => void>();
let current: UpdateState = { kind: "idle" };

export function getUpdateState(): UpdateState {
  return current;
}

export function setUpdateState(next: UpdateState): void {
  current = next;
  listeners.forEach((listener) => {
    listener();
  });
}

export function subscribeUpdateState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
