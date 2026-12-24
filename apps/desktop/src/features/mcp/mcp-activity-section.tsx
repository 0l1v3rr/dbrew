import { RefreshCwIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { SqlCode } from "@/components/sql-code.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { clearMcpLog, loadMcpLog, type McpLogEntry } from "@/features/mcp/api.ts";
import { SettingsRow } from "@/features/settings/settings-row.tsx";
import { SettingsSection } from "@/features/settings/settings-section.tsx";
import { errorMessage } from "@/lib/error-message.ts";
import { cn } from "@/lib/utils.ts";

export function McpActivitySection(): React.JSX.Element {
  const [entries, setEntries] = useState<McpLogEntry[]>([]);

  function refresh(): void {
    loadMcpLog().then(setEntries, (error: unknown) => {
      toast.add({
        title: "Could not load the activity",
        description: errorMessage(error),
        type: "error",
      });
    });
  }

  useEffect(() => {
    let active = true;
    loadMcpLog().then(
      (loaded) => {
        if (active) {
          setEntries(loaded);
        }
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <SettingsSection title="Activity">
      <SettingsRow
        title="Recent Calls"
        description={
          entries.length > 0
            ? "The latest calls AI clients made. The list stays on this machine."
            : "No calls yet. Every call an AI client makes is listed here."
        }
      >
        <Button variant="outline" size="sm" onClick={refresh}>
          <RefreshCwIcon data-icon="inline-start" className="text-muted-foreground" />
          Refresh
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="hover:text-destructive"
          disabled={entries.length === 0}
          onClick={() => {
            clearMcpLog().then(
              () => {
                setEntries([]);
              },
              (error: unknown) => {
                toast.add({
                  title: "Could not clear the activity",
                  description: errorMessage(error),
                  type: "error",
                });
              },
            );
          }}
        >
          Clear
        </Button>
      </SettingsRow>
      {entries.length > 0 && (
        <ScrollArea className="[&>[data-slot=scroll-area-viewport]]:max-h-96">
          <ul className="divide-y">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-1 px-4 py-3 text-xs">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="min-w-0 truncate text-sm">
                    <span className="font-mono">{entry.tool}</span>
                    {entry.connection && ` on ${entry.connection}`}
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {entry.client ?? "Unknown client"}, {new Date(entry.at).toLocaleString()}
                  </span>
                </div>
                {entry.statement && (
                  <span
                    className="truncate font-mono text-muted-foreground"
                    title={entry.statement}
                  >
                    <SqlCode>{entry.statement}</SqlCode>
                  </span>
                )}
                <span className={cn(!entry.ok && "text-destructive")}>{entry.outcome}</span>
              </li>
            ))}
          </ul>
        </ScrollArea>
      )}
    </SettingsSection>
  );
}
