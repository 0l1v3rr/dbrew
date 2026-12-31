import type { StructureChange } from "@/bindings.gen.ts";
import { ChangeFormDialog, type ChangeFormDialogProps } from "@/components/change-form-dialog.tsx";
import { structureChangeSql } from "@/features/structure/api.ts";

/** What every form of the Structure tab needs from the tab. */
export type StructureFormContext = {
  connectionId: string;
  production: boolean;
  /** Runs the SQL; fails with the message of the database. */
  onRun: (change: StructureChange, sql: string) => Promise<void>;
  onClose: () => void;
};

export type StructureFormDialogProps = StructureFormContext &
  Omit<ChangeFormDialogProps<StructureChange>, "loadPreview" | "language">;

export function StructureFormDialog({
  connectionId,
  ...props
}: StructureFormDialogProps): React.JSX.Element {
  return (
    <ChangeFormDialog
      {...props}
      loadPreview={(change) => structureChangeSql(connectionId, change)}
    />
  );
}
