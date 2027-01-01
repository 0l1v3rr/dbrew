import { lazy, Suspense, useState } from "react";
import { formatJsonText, isJsonText, keepJsonLayout } from "@/components/data-grid/json-text.ts";
import type { CellValue, DataGridColumn } from "@/components/data-grid/types.ts";
import { Shortcut } from "@/components/shortcut.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";

const CodeViewer = lazy(async () => ({
  default: (await import("@/components/sql-editor/code-viewer.tsx")).CodeViewer,
}));

export type JsonCellDialogProps = {
  column: DataGridColumn;
  value: CellValue;
  /** Gets the new value; left out where the cell cannot be edited. */
  onApply?: (value: CellValue) => void;
  onClose: () => void;
};

/** A JSON document, formatted to read and edit. Mount it per cell. */
export function JsonCellDialog({
  column,
  value,
  onApply,
  onClose,
}: JsonCellDialogProps): React.JSX.Element {
  const [open, setOpen] = useState(true);
  const [text, setText] = useState(() => formatJsonText(value ?? ""));
  const valid = isJsonText(text);

  const apply = (next: CellValue): void => {
    onApply?.(next);
    setOpen(false);
  };
  const applyText = (): void => {
    if (onApply && valid) {
      apply(keepJsonLayout(text, value));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      disablePointerDismissal={onApply !== undefined}
      onOpenChangeComplete={(next) => {
        if (!next) {
          onClose();
        }
      }}
    >
      <DialogContent
        className="flex h-[70vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        onKeyDownCapture={(event) => {
          // Before the editor, where the same keys add a line.
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            event.stopPropagation();
            applyText();
          }
        }}
      >
        <div className="flex flex-col gap-1 border-b px-6 py-4">
          <DialogTitle className="truncate pr-8 font-mono text-sm font-medium">
            {column.title}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {onApply
              ? "JSON. It is saved with the other changes of the table."
              : "JSON, read only."}
          </DialogDescription>
        </div>
        <div className="min-h-0 flex-1">
          <Suspense fallback={<Skeleton className="m-3 h-24" />}>
            <CodeViewer
              value={text}
              language="json"
              fill
              autoFocus
              aria-label={column.title}
              onChange={onApply && setText}
            />
          </Suspense>
        </div>
        {onApply && (
          <DialogFooter className="items-center border-t px-6 py-4">
            {column.nullable && (
              <Button
                variant="outline"
                className="sm:mr-auto"
                onClick={() => {
                  apply(null);
                }}
              >
                Set NULL
              </Button>
            )}
            {!valid && text.trim() !== "" && (
              <p role="alert" className="text-sm text-destructive">
                This is not valid JSON.
              </p>
            )}
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button disabled={!valid} onClick={applyText}>
              Apply
              <Shortcut keys={["mod", "enter"]} />
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
