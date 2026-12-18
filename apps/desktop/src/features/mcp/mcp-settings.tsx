import { useEffect, useState } from "react";
import type { ConnectionStore } from "@/features/connections/use-connection-store.ts";
import { loadMcpStatus, type McpStatus } from "@/features/mcp/api.ts";
import { McpAccessSection } from "@/features/mcp/mcp-access-section.tsx";
import { McpActivitySection } from "@/features/mcp/mcp-activity-section.tsx";
import { McpClientSection } from "@/features/mcp/mcp-client-section.tsx";
import { McpServerSection } from "@/features/mcp/mcp-server-section.tsx";

export type McpSettingsProps = {
  store: Pick<ConnectionStore, "connections" | "setAiAccess">;
};

export function McpSettings({ store }: McpSettingsProps): React.JSX.Element | null {
  const [status, setStatus] = useState<McpStatus | null>(null);

  useEffect(() => {
    let active = true;
    loadMcpStatus().then(
      (loaded) => {
        if (active) {
          setStatus(loaded);
        }
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  if (!status) {
    return null;
  }

  return (
    <>
      <McpServerSection status={status} onStatusChange={setStatus} />
      <McpClientSection name={status.name} port={status.port} />
      <McpAccessSection store={store} />
      <McpActivitySection />
    </>
  );
}
