import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Field, FieldLabel } from "@/components/ui/field.tsx";
import { Input } from "@/components/ui/input.tsx";

const tableName = "order_items";

export function DropTableDialog(): React.JSX.Element {
  const [confirmation, setConfirmation] = useState("");

  return (
    <AlertDialog
      onOpenChange={() => {
        setConfirmation("");
      }}
    >
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        <Trash2Icon data-icon="inline-start" />
        Drop Table
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive">
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Drop {tableName}?</AlertDialogTitle>
          <AlertDialogDescription>
            This deletes the table and its 48,210 rows on the production connection. It cannot be
            undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <pre className="rounded-md bg-muted px-3 py-2 font-mono text-xs">
          DROP TABLE public.{tableName};
        </pre>
        <Field>
          <FieldLabel htmlFor="drop-confirmation">
            Type <span className="font-mono">{tableName}</span> to confirm
          </FieldLabel>
          <Input
            id="drop-confirmation"
            autoComplete="off"
            value={confirmation}
            onChange={(event) => {
              setConfirmation(event.target.value);
            }}
          />
        </Field>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={confirmation !== tableName}>
            Drop Table
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
