import { CircleAlertIcon, XIcon } from "lucide-react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import { Button } from "@/components/ui/button.tsx";

export type TableErrorProps = {
  title: string;
  message: string;
  onDismiss?: () => void;
};

export function TableError({ title, message, onDismiss }: TableErrorProps): React.JSX.Element {
  return (
    <Alert
      variant="destructive"
      className="shrink-0 rounded-none border-x-0 border-t-0 bg-destructive/10 px-3 py-2 text-xs"
    >
      <CircleAlertIcon className="size-3.5" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="max-h-24 overflow-auto font-mono text-xs break-words whitespace-pre-wrap">
        {message}
      </AlertDescription>
      {onDismiss && (
        <AlertAction className="top-1 right-1.5">
          <Button variant="ghost" size="icon-xs" aria-label="Dismiss" onClick={onDismiss}>
            <XIcon />
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
}
