import { useSyncExternalStore } from "react";
import { checkForUpdates, installFoundUpdate } from "@/features/updates/check-for-updates.ts";
import { UpdateButton } from "@/features/updates/update-button.tsx";
import { getUpdateState, subscribeUpdateState } from "@/features/updates/update-store.ts";

export function SidebarUpdateButton(): React.JSX.Element {
  const state = useSyncExternalStore(subscribeUpdateState, getUpdateState);

  return (
    <UpdateButton
      status={state.kind}
      version={"update" in state ? state.update.version : null}
      onCheck={() => void checkForUpdates(false)}
      onInstall={installFoundUpdate}
    />
  );
}
