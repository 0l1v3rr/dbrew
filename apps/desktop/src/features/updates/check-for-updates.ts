import { toast } from "@/components/ui/toast.tsx";
import { logWarning } from "@/features/diagnostics/api.ts";
import { findUpdate, installUpdate, type Update } from "@/features/updates/api.ts";
import { getUpdateState, setUpdateState } from "@/features/updates/update-store.ts";
import { errorMessage } from "@/lib/error-message.ts";

let offerToast: string | null = null;

function closeOffer(): void {
  if (offerToast !== null) {
    toast.close(offerToast);
    offerToast = null;
  }
}

/** Installs the update a check has found, and restarts. Does nothing when there is none. */
export function installFoundUpdate(): void {
  const state = getUpdateState();
  if (state.kind !== "available") {
    return;
  }
  const { update } = state;
  setUpdateState({ kind: "installing", update });
  closeOffer();
  const id = toast.add({
    title: `Installing DBrew ${update.version}`,
    description: "DBrew restarts when it is done.",
    type: "loading",
    timeout: 0,
  });
  installUpdate(update).catch((error: unknown) => {
    setUpdateState({ kind: "available", update });
    toast.update(id, {
      title: "Could not install the update",
      description: errorMessage(error),
      type: "error",
      timeout: 5000,
    });
  });
}

function offer(update: Update): void {
  closeOffer();
  offerToast = toast.add({
    title: `DBrew ${update.version} is available`,
    description: `You have ${update.currentVersion}. Your connections and settings are kept.`,
    timeout: 0,
    actionProps: {
      children: "Update",
      onClick: installFoundUpdate,
    },
  });
}

/** `quiet` is the check at startup: it only speaks up when there is an update. */
export async function checkForUpdates(quiet: boolean): Promise<void> {
  const before = getUpdateState();
  if (before.kind === "checking" || before.kind === "installing") {
    return;
  }
  setUpdateState({ kind: "checking" });
  try {
    const update = await findUpdate();
    setUpdateState(update ? { kind: "available", update } : { kind: "idle" });
    if (update) {
      offer(update);
    } else if (!quiet) {
      toast.add({ title: "DBrew is up to date", type: "success" });
    }
  } catch (error) {
    setUpdateState(before);
    if (quiet) {
      logWarning(`Update check failed: ${errorMessage(error)}`);
    } else {
      toast.add({
        title: "Could not check for updates",
        description: errorMessage(error),
        type: "error",
      });
    }
  }
}
