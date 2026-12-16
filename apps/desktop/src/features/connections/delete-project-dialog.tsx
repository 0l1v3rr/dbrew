import { useState } from "react";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Field, FieldLabel } from "@/components/ui/field.tsx";
import type { Project } from "@/features/connections/types.ts";

export type DeleteProjectDialogProps = {
  project: Project | null;
  connectionCount: number;
  onCancel: () => void;
  onConfirm: (project: Project, withConnections: boolean) => void;
};

export function DeleteProjectDialog({
  project,
  connectionCount,
  onCancel,
  onConfirm,
}: DeleteProjectDialogProps): React.JSX.Element {
  const [withConnections, setWithConnections] = useState(false);
  const connections = `${String(connectionCount)} ${connectionCount === 1 ? "connection" : "connections"}`;

  return (
    <ConfirmDeleteDialog
      open={project !== null}
      title="Delete Project"
      description={`This project will be deleted, along with its settings and icon. Its ${connections} move out of the project unless you delete them too.`}
      confirmText={project?.name ?? ""}
      actionLabel="Delete Project"
      onOpenChange={(open) => {
        if (!open) {
          setWithConnections(false);
          onCancel();
        }
      }}
      onConfirm={() => {
        if (project) {
          onConfirm(project, withConnections);
        }
        setWithConnections(false);
      }}
    >
      <Field orientation="horizontal">
        <Checkbox
          id="delete-project-connections"
          checked={withConnections}
          disabled={connectionCount === 0}
          onCheckedChange={setWithConnections}
        />
        <FieldLabel htmlFor="delete-project-connections" className="font-normal">
          Also delete its {connections}
        </FieldLabel>
      </Field>
    </ConfirmDeleteDialog>
  );
}
