import { PencilIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { engines } from "@/engines.gen.ts";
import { demoConnections, demoProjects } from "@/features/connections/demo-connections.ts";
import type { ConnectionDialogRequest } from "@/features/connections/types.ts";
import { ConnectionDialog } from "@/features/connection-dialog/connection-dialog.tsx";

const shopProduction = demoConnections.find((connection) => connection.id === "shop-prod");

export function NewConnectionDemo(): React.JSX.Element {
  const [request, setRequest] = useState<ConnectionDialogRequest | null>(null);

  return (
    <>
      <Button
        onClick={() => {
          setRequest({ kind: "new" });
        }}
      >
        <PlusIcon data-icon="inline-start" />
        New Connection
      </Button>
      {shopProduction && (
        <Button
          variant="outline"
          onClick={() => {
            setRequest({ kind: "edit", connection: shopProduction, projectId: "shop" });
          }}
        >
          <PencilIcon data-icon="inline-start" className="text-muted-foreground" />
          Edit Connection
        </Button>
      )}
      {shopProduction && (
        <Button
          variant="outline"
          onClick={() => {
            setRequest({
              kind: "edit",
              connection: shopProduction,
              projectId: "shop",
              proposal: {
                id: 1,
                client: "claude-code",
                connection: { ...shopProduction, name: "Shop Live" },
                projectId: null,
                changes: [
                  { label: "Name", before: shopProduction.name ?? null, after: "Shop Live" },
                  { label: "Project", before: "Shop", after: null },
                ],
              },
            });
          }}
        >
          <SparklesIcon data-icon="inline-start" className="text-muted-foreground" />
          Edit by an AI Client
        </Button>
      )}
      <ConnectionDialog
        request={request}
        engines={engines}
        projects={demoProjects}
        onSave={(connection) => {
          toast.add({ title: `Saved ${connection.name ?? "the connection"}`, type: "success" });
          return Promise.resolve();
        }}
        onClose={() => {
          setRequest(null);
        }}
      />
    </>
  );
}
