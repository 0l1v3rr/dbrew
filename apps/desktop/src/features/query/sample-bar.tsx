import { Button } from "@/components/ui/button.tsx";
import type { SchemaNode } from "@/features/connections/types.ts";
import { sampleStatements } from "@/features/query/sample-statements.ts";
import { usePreferences } from "@/features/settings/use-preferences.ts";

export type SampleBarProps = {
  table: SchemaNode;
  onPick: (sql: string) => void;
};

export function SampleBar({ table, onPick }: SampleBarProps): React.JSX.Element | null {
  const { rowLimit } = usePreferences();
  const samples = sampleStatements(table, rowLimit);

  if (samples.length === 0) {
    return null;
  }

  return (
    <div
      role="toolbar"
      aria-label="Sample statements"
      className="flex h-9 shrink-0 items-center gap-1 overflow-x-auto border-t px-2"
    >
      <span className="mr-1 text-xs whitespace-nowrap text-muted-foreground">{table.label}</span>
      {samples.map((sample) => (
        <Button
          key={sample.label}
          variant="outline"
          size="xs"
          className="font-mono"
          onClick={() => {
            onPick(sample.sql);
          }}
        >
          {sample.label}
        </Button>
      ))}
    </div>
  );
}
