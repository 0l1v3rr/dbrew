import { ArrowRightIcon, SparklesIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.tsx";
import type { ConnectionProposal } from "@/features/connections/types.ts";

export function ProposalNotice({ proposal }: { proposal: ConnectionProposal }): React.JSX.Element {
  const client = proposal.client ?? "An AI client";
  const editing = proposal.changes.length > 0;

  return (
    <Alert className="mx-6 mt-4 w-auto shrink-0">
      <SparklesIcon />
      <AlertTitle>
        {client} {editing ? "wants to change this connection" : "filled in this connection"}
      </AlertTitle>
      <AlertDescription>
        {editing ? (
          <ul>
            {proposal.changes.map((change) => (
              <li key={change.label} className="wrap-anywhere">
                {change.label}: {change.before ?? "None"}{" "}
                <ArrowRightIcon aria-label="to" className="inline size-3" />{" "}
                <span className="font-medium text-foreground">{change.after ?? "None"}</span>
              </li>
            ))}
          </ul>
        ) : (
          "Check it, fill in what is missing and save. The AI never sees your passwords."
        )}
      </AlertDescription>
    </Alert>
  );
}
