import { useState } from "react";
import { z } from "zod";
import { Input } from "@/components/ui/input.tsx";
import { Switch } from "@/components/ui/switch.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { type McpStatus, saveMcpSettings } from "@/features/mcp/api.ts";
import { SettingsRow } from "@/features/settings/settings-row.tsx";
import { SettingsSection } from "@/features/settings/settings-section.tsx";
import { errorMessage } from "@/lib/error-message.ts";

const portSchema = z.coerce.number().int().min(1024).max(65535);

export type McpServerSectionProps = {
  status: McpStatus;
  onStatusChange: (status: McpStatus) => void;
};

export function McpServerSection({
  status,
  onStatusChange,
}: McpServerSectionProps): React.JSX.Element {
  const [port, setPort] = useState(String(status.port));
  const parsedPort = portSchema.safeParse(port);

  function save(enabled: boolean, nextPort: number): void {
    saveMcpSettings(enabled, nextPort).then(onStatusChange, (error: unknown) => {
      toast.add({
        title: "Could not save the setting",
        description: errorMessage(error),
        type: "error",
      });
    });
  }

  function savePort(): void {
    if (parsedPort.success && parsedPort.data !== status.port) {
      save(status.enabled, parsedPort.data);
    }
  }

  return (
    <SettingsSection title="Server">
      <SettingsRow
        title="MCP Server"
        description={
          status.enabled && !status.running ? (
            <span className="text-destructive">{status.error ?? "The server is not running."}</span>
          ) : status.enabled ? (
            `Running on 127.0.0.1:${String(status.port)}. Only this machine can reach it.`
          ) : (
            "Off. AI clients cannot reach DBrew."
          )
        }
      >
        <Switch
          aria-label="MCP server"
          checked={status.enabled}
          onCheckedChange={(enabled) => {
            save(enabled, status.port);
          }}
        />
      </SettingsRow>
      <SettingsRow
        title="Port"
        description="Between 1024 and 65535. Clients need the new address after a change."
      >
        <Input
          aria-label="Port"
          inputMode="numeric"
          className="w-24 bg-background font-mono"
          aria-invalid={!parsedPort.success}
          value={port}
          onChange={(event) => {
            setPort(event.target.value);
          }}
          onBlur={savePort}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              savePort();
            }
          }}
        />
      </SettingsRow>
    </SettingsSection>
  );
}
