import { useState } from "react";
import type { EngineInfo } from "@/bindings.gen.ts";
import { Dialog, DialogContent } from "@/components/ui/dialog.tsx";
import type { ConnectionSecrets, ConnectionInput } from "@/features/connections/api.ts";
import type { ConnectionDialogRequest, Project } from "@/features/connections/types.ts";
import { ConnectionWizard } from "@/features/connection-dialog/connection-wizard.tsx";

export type ConnectionDialogProps = {
  request: ConnectionDialogRequest | null;
  engines: EngineInfo[];
  projects: Project[];
  onSave: (connection: ConnectionInput, secrets: ConnectionSecrets) => Promise<unknown>;
  onClose: () => void;
};

export function ConnectionDialog({
  request,
  engines,
  projects,
  onSave,
  onClose,
}: ConnectionDialogProps): React.JSX.Element {
  const [shown, setShown] = useState({ request, key: 0 });
  if (request && request !== shown.request) {
    setShown({ request, key: shown.key + 1 });
  }

  return (
    <Dialog
      open={request !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex h-[min(42rem,calc(100vh-4rem))] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
      >
        <ConnectionWizard
          key={shown.key}
          request={shown.request ?? { kind: "new" }}
          engines={engines}
          projects={projects}
          onSave={onSave}
          onDone={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}
