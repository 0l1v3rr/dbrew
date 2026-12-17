import { useState } from "react";
import type { HostKey } from "@/bindings.gen.ts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog.tsx";

export type HostKeyDialogProps = {
  hostKey: HostKey | null;
  actionLabel: string;
  onTrust: (fingerprint: string) => void;
  onClose: () => void;
};

export function HostKeyDialog({
  hostKey,
  actionLabel,
  onTrust,
  onClose,
}: HostKeyDialogProps): React.JSX.Element {
  const [shown, setShown] = useState(hostKey);
  if (hostKey && hostKey !== shown) {
    setShown(hostKey);
  }
  const server = shown ? `${shown.host}:${String(shown.port)}` : "";

  return (
    <Dialog
      open={hostKey !== null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent showCloseButton={false} className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <div className="flex flex-col gap-2 p-6">
          <DialogTitle className="text-base font-medium">
            {shown?.changed ? "The SSH Server Key Changed" : "Trust This SSH Server?"}
          </DialogTitle>
          <DialogDescription>
            {shown?.changed
              ? `${server} shows a different key than the one you trusted.`
              : `DBrew has not connected to ${server} before. Compare the fingerprint with the one the server's owner gave you.`}
          </DialogDescription>
        </div>
        <div className="flex flex-col gap-4 border-t bg-inset p-6">
          {shown?.changed && (
            <Alert variant="destructive">
              <AlertTitle>Someone may be intercepting the connection</AlertTitle>
              <AlertDescription>
                Trust the new key only if you know why it changed, for example because the server
                was reinstalled.
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Key Fingerprint</span>
            <code className="rounded-md border bg-background px-3 py-2 font-mono text-xs break-all select-text">
              {shown?.fingerprint}
            </code>
          </div>
        </div>
        <DialogFooter className="border-t px-6 py-4">
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button
            type="button"
            variant={shown?.changed ? "destructive" : "default"}
            onClick={() => {
              if (hostKey) {
                onTrust(hostKey.fingerprint);
              }
            }}
          >
            {shown?.changed ? "Trust the New Key" : actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
