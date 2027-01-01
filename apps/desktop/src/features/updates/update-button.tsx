import { DownloadIcon, RefreshCwIcon } from "lucide-react";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";

export type UpdateButtonProps = {
  status: "idle" | "checking" | "available" | "installing";
  /** The new version, once there is one. */
  version: string | null;
  onCheck: () => void;
  onInstall: () => void;
};

/** Looks for a new version, and installs it once there is one. */
export function UpdateButton({
  status,
  version,
  onCheck,
  onInstall,
}: UpdateButtonProps): React.JSX.Element {
  if (status === "idle" || status === "checking") {
    const checking = status === "checking";
    return (
      <TooltipIconButton
        label="Check for Updates"
        className="text-muted-foreground"
        disabled={checking}
        onClick={onCheck}
      >
        {checking ? <Spinner /> : <RefreshCwIcon />}
      </TooltipIconButton>
    );
  }

  const installing = status === "installing";
  return (
    <TooltipIconButton
      label={`Update to DBrew ${version ?? ""}`}
      description="Installs it and restarts DBrew."
      size="xs"
      variant="default"
      disabled={installing}
      onClick={onInstall}
    >
      {installing ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <DownloadIcon data-icon="inline-start" />
      )}
      {installing ? "Updating" : "Update"}
    </TooltipIconButton>
  );
}
