import { useMemo, useState } from "react";
import { CodeBlock } from "@/components/code-block.tsx";
import { SqlCode } from "@/components/sql-code.tsx";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog.tsx";
import { Alert, AlertDescription } from "@/components/ui/alert.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Field, FieldLabel } from "@/components/ui/field.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import type { StructureSupport } from "@/features/structure/api.ts";
import {
  type ChangeOptions,
  type ChangeRequest,
  describeChange,
  toStructureChange,
} from "@/features/structure/structure-model.ts";
import { useChangeSql } from "@/features/structure/use-change-sql.ts";

export type StructureChangeDialogProps = {
  connectionId: string;
  /** Typed to confirm a change that names several things. */
  connectionName: string;
  production: boolean;
  request: ChangeRequest | null;
  support: Pick<StructureSupport, "cascade" | "restartIdentity"> | undefined;
  onConfirm: (request: ChangeRequest, sql: string) => void;
  onClose: () => void;
};

const noOptions: ChangeOptions = { cascade: false, restartIdentity: false };

export function StructureChangeDialog({
  connectionId,
  connectionName,
  production,
  request,
  support,
  onConfirm,
  onClose,
}: StructureChangeDialogProps): React.JSX.Element {
  const [options, setOptions] = useState(noOptions);
  // The last request stays on screen while the dialog closes.
  const [last, setLast] = useState(request);
  if (request !== null && request !== last) {
    setLast(request);
    setOptions(noOptions);
  }
  const shownRequest = request ?? last;
  const change = useMemo(
    () => (shownRequest ? toStructureChange(shownRequest, options) : null),
    [shownRequest, options],
  );

  const { sql, error } = useChangeSql(connectionId, change);
  const text = shownRequest ? describeChange(shownRequest) : null;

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
      {support?.restartIdentity && shownRequest?.kind === "truncate" && (
        <Field orientation="horizontal">
          <Checkbox
            id="structure-change-restart"
            checked={options.restartIdentity}
            onCheckedChange={(restartIdentity) => {
              setOptions((current) => ({ ...current, restartIdentity }));
            }}
          />
          <FieldLabel htmlFor="structure-change-restart" className="font-normal">
            Number new rows from 1 again (RESTART IDENTITY)
          </FieldLabel>
        </Field>
      )}
      {support?.cascade && text !== null && text.cascadeLabel !== null && (
        <Field orientation="horizontal">
          <Checkbox
            id="structure-change-cascade"
            checked={options.cascade}
            onCheckedChange={(cascade) => {
              setOptions((current) => ({ ...current, cascade }));
            }}
          />
          <FieldLabel htmlFor="structure-change-cascade" className="font-normal">
            {text.cascadeLabel}
          </FieldLabel>
        </Field>
      )}
      {sql === null && error !== null ? (
        <Alert variant="destructive" className="border-transparent bg-destructive/10">
          <AlertDescription className="font-mono text-xs break-words whitespace-pre-wrap">
            {error}
          </AlertDescription>
        </Alert>
      ) : sql === null ? (
        <Skeleton className="h-9" />
      ) : (
        <CodeBlock className="max-h-40">
          <SqlCode>{sql}</SqlCode>
        </CodeBlock>
      )}
    </ConfirmDeleteDialog>
  );
}
