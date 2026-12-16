import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";

const tableName = "order_items";

export function DropTableDialog(): React.JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="destructive"
        onClick={() => {
          setOpen(true);
        }}
      >
        <Trash2Icon data-icon="inline-start" />
        Drop Table
      </Button>
      <ConfirmDeleteDialog
        open={open}
        title={`Drop ${tableName}`}
        description="This deletes the table and its 48,210 rows on the production connection."
        confirmText={tableName}
        actionLabel="Drop Table"
        onOpenChange={setOpen}
        onConfirm={() => {
          setOpen(false);
        }}
      >
        <pre className="rounded-md border bg-background px-3 py-2 font-mono text-xs">
          DROP TABLE public.{tableName};
        </pre>
      </ConfirmDeleteDialog>
    </>
  );
}
