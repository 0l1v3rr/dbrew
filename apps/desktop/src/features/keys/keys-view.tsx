import { Spinner } from "@/components/ui/spinner.tsx";
import { NotConnected } from "@/features/connections/not-connected.tsx";
import { connectionName } from "@/features/connections/types.ts";
import { ConnectedKeys, type ConnectedKeysProps } from "@/features/keys/connected-keys.tsx";

export type KeysViewProps = ConnectedKeysProps & {
  onConnect: () => void;
};

/** The keys of a key-value database, and what is in the one that is picked. */
export function KeysView({ onConnect, ...props }: KeysViewProps): React.JSX.Element {
  const { connection } = props;
  if (connection.status === "connected") {
    return <ConnectedKeys {...props} />;
  }
  return connection.status === "connecting" ? (
    <div className="flex h-full items-center justify-center">
      <Spinner aria-label="Connecting" />
    </div>
  ) : (
    <NotConnected
      message={connection.error ?? `Connect to ${connectionName(connection)} to see its keys.`}
      onConnect={onConnect}
    />
  );
}
