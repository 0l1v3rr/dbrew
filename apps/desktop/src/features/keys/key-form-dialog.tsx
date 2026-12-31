import { ChangeFormDialog, type ChangeFormDialogProps } from "@/components/change-form-dialog.tsx";
import { type KeyChange, keyChangeCommands } from "@/features/keys/api.ts";

/** What every form of the Keys tab needs from the tab. */
export type KeyFormContext = {
  connectionId: string;
  production: boolean;
  onRun: (change: KeyChange, commands: string) => Promise<void>;
  onClose: () => void;
};

export type KeyFormDialogProps = KeyFormContext &
  Omit<ChangeFormDialogProps<KeyChange>, "loadPreview" | "language">;

export function KeyFormDialog({ connectionId, ...props }: KeyFormDialogProps): React.JSX.Element {
  return (
    <ChangeFormDialog
      {...props}
      language="redis"
      loadPreview={(change) => keyChangeCommands(connectionId, change)}
    />
  );
}
