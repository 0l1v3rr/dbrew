import { useEffect, useMemo, useState } from "react";
import type { StructureChange } from "@/bindings.gen.ts";
import { CodeBlock } from "@/components/code-block.tsx";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog.tsx";
import { Alert, AlertDescription } from "@/components/ui/alert.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Field, FieldLabel } from "@/components/ui/field.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { structureChangeSql } from "@/features/structure/api.ts";
import {
  type ChangeRequest,
  describeChange,
  toStructureChange,
} from "@/features/structure/structure-model.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type StructureChangeDialogProps = {
  connectionId: string;
  /** Typed to confirm a change that names several things. */
  connectionName: string;
  production: boolean;
  request: ChangeRequest | null;
  /** The engine has CASCADE. */
  cascades: boolean;
  onConfirm: (request: ChangeRequest, sql: string) => void;
  onClose: () => void;
};

type Preview = { change: StructureChange; sql: string | null; error: string | null };

export function StructureChangeDialog({
  connectionId,
  connectionName,
  production,
  request,
  cascades,
  onConfirm,
  onClose,
}: StructureChangeDialogProps): React.JSX.Element {
  const [cascade, setCascade] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  // The last request stays on screen while the dialog closes.
  const [last, setLast] = useState(request);
  if (request !== null && request !== last) {
    setLast(request);
    setCascade(false);
  }
  const shownRequest = request ?? last;
  const change = useMemo(
    () => (shownRequest ? toStructureChange(shownRequest, cascade) : null),
    [shownRequest, cascade],
  );

  useEffect(() => {
    if (change === null) {
      return;
    }

    let active = true;
    structureChangeSql(connectionId, change).then(
      (sql) => {
        if (active) {
          setPreview({ change, sql, error: null });
        }
      },
      (error: unknown) => {
        if (active) {
          setPreview({ change, sql: null, error: errorMessage(error) });
        }
      },
    );

    return () => {
      active = false;
    };
  }, [connectionId, change]);

  const text = shownRequest ? describeChange(shownRequest) : null;
  const shown = preview !== null && preview.change === change ? preview : null;
  const sql = shown?.sql ?? null;

  return (
    <ConfirmDeleteDialog
      open={request !== null}
      title={text?.title ?? ""}
      description={
        <>
          {text?.description}
          {production && (
            <span className="font-semibold text-destructive">
              {" "}
              This is a production connection.
            </span>
          )}
        </>
      }
      confirmText={text?.confirmText ?? connectionName}
      actionLabel={text?.actionLabel ?? ""}
      disabled={sql === null}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      onConfirm={() => {
        if (request && sql !== null) {
          onConfirm(request, sql);
        }
      }}
    >
      {cascades && (
        <Field orientation="horizontal">
          <Checkbox id="structure-change-cascade" checked={cascade} onCheckedChange={setCascade} />
          <FieldLabel htmlFor="structure-change-cascade" className="font-normal">
            {text?.cascadeLabel}
          </FieldLabel>
        </Field>
      )}
      {shown !== null && shown.error !== null ? (
        <Alert variant="destructive" className="border-transparent bg-destructive/10">
          <AlertDescription className="font-mono text-xs break-words whitespace-pre-wrap">
            {shown.error}
          </AlertDescription>
        </Alert>
      ) : sql === null ? (
        <Skeleton className="h-9" />
      ) : (
        <CodeBlock className="max-h-40">{sql}</CodeBlock>
      )}
    </ConfirmDeleteDialog>
  );
}
