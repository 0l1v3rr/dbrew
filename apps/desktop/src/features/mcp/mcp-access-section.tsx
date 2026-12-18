import { aiAccessOptions, toAiAccess } from "@/components/ai-access.ts";
import { ConnectionSummary } from "@/components/connection-summary.tsx";
import { OptionSelect } from "@/components/option-select.tsx";
import { connectionName } from "@/features/connections/types.ts";
import type { ConnectionStore } from "@/features/connections/use-connection-store.ts";
import { SettingsRow } from "@/features/settings/settings-row.tsx";
import { SettingsSection } from "@/features/settings/settings-section.tsx";

export type McpAccessSectionProps = {
  store: Pick<ConnectionStore, "connections" | "setAiAccess">;
};

export function McpAccessSection({ store }: McpAccessSectionProps): React.JSX.Element {
  const connections = [...store.connections.values()];

  return (
    <SettingsSection title="Access">
      <SettingsRow
        title="AI Access"
        description={
          connections.length > 0
            ? "What AI clients may do on each connection. A change on a production connection always asks you first."
            : "Add a connection, then choose here what AI clients may do on it."
        }
      />
      {connections.map((connection) => (
        <div key={connection.id} className="flex items-center gap-4 px-4 py-3">
          <ConnectionSummary
            engine={connection.engine}
            name={connectionName(connection)}
            host={connection.host}
            environment={connection.environment}
          />
          <OptionSelect
            label={`AI access for ${connectionName(connection)}`}
            options={aiAccessOptions}
            value={connection.aiAccess}
            className="w-40 bg-background"
            onValueChange={(value) => {
              const access = toAiAccess(value);
              if (access) {
                store.setAiAccess(connection.id, access);
              }
            }}
          />
        </div>
      ))}
    </SettingsSection>
  );
}
