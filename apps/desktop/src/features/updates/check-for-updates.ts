import { toast } from "@/components/ui/toast.tsx";
import { logWarning } from "@/features/diagnostics/api.ts";
import { findUpdate, installUpdate, type Update } from "@/features/updates/api.ts";
import { errorMessage } from "@/lib/error-message.ts";

function install(update: Update): void {
  const id = toast.add({
    title: `Installing DBrew ${update.version}`,
    description: "DBrew restarts when it is done.",
    type: "loading",
    timeout: 0,
  });
  installUpdate(update).catch((error: unknown) => {
    toast.update(id, {
      title: "Could not install the update",
      description: errorMessage(error),
      type: "error",
      timeout: 5000,
    });
  });
}

function offer(update: Update): void {
  toast.add({
    title: `DBrew ${update.version} is available`,
    description: `You have ${update.currentVersion}. Your connections and settings are kept.`,
    timeout: 0,
    actionProps: {
      children: "Update",
      onClick: () => {
        install(update);
      },
    },
  });
}

/** `quiet` is the check at startup: it only speaks up when there is an update. */
export async function checkForUpdates(quiet: boolean): Promise<void> {
  try {
    const update = await findUpdate();
    if (update) {
      offer(update);
    } else if (!quiet) {
      toast.add({ title: "DBrew is up to date", type: "success" });
    }
  } catch (error) {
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
