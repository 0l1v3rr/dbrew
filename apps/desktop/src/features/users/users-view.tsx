import { Spinner } from "@/components/ui/spinner.tsx";
import { NotConnected } from "@/features/connections/not-connected.tsx";
import { connectionName } from "@/features/connections/types.ts";
import { ConnectedUsers, type ConnectedUsersProps } from "@/features/users/connected-users.tsx";

export type UsersViewProps = ConnectedUsersProps & {
  onConnect: () => void;
};

/** The users of the server of a connection, and what each of them may do. */
export function UsersView({ onConnect, ...props }: UsersViewProps): React.JSX.Element {
  const { connection } = props;
  if (connection.status === "connected") {
    return <ConnectedUsers {...props} />;
  }
  return connection.status === "connecting" ? (
    <div className="flex h-full items-center justify-center">
      <Spinner aria-label="Connecting" />
    </div>
  ) : (
    <NotConnected
      message={connection.error ?? `Connect to ${connectionName(connection)} to see its users.`}
      onConnect={onConnect}
    />
  );
}
