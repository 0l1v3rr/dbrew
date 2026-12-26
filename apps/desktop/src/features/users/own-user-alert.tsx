import { TriangleAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert.tsx";

export type OwnUserAlertProps = {
  /** What follows from that. */
  children: React.ReactNode;
};

/** Before a change to the user DBrew itself logs in with. */
export function OwnUserAlert({ children }: OwnUserAlertProps): React.JSX.Element {
  return (
    <Alert className="border-warning/40 bg-warning/10">
      <TriangleAlertIcon className="text-warning" />
      <AlertDescription className="text-foreground">
        This connection logs in as this user. {children}
      </AlertDescription>
    </Alert>
  );
}
