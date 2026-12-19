import { Button } from "@/components/ui/button.tsx";
import type { ConnectionStatus } from "@/features/connections/types.ts";

export type ConnectionStateProps = {
  status: ConnectionStatus;
  error?: string;
  onConnect: () => void;
};

export function ConnectionState({
  status,
  error,
  onConnect,
}: ConnectionStateProps): React.JSX.Element {
  if (status === "connecting" || status === "connected") {
    return (
      <p className="py-1 pl-9 text-[11px] text-muted-foreground">
        {status === "connecting" ? "Connecting..." : "Nothing in this database yet"}
      </p>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5 py-1 pr-2 pl-9">
      {status === "failed" ? (
        <p role="alert" className="font-mono text-[11px] wrap-anywhere text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-[11px] text-muted-foreground">Not connected</p>
      )}
      <Button variant="outline" size="xs" onClick={onConnect}>
        {status === "failed" ? "Retry" : "Connect"}
      </Button>
    </div>
  );
}
