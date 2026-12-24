import { ArrowRightIcon, FunctionSquareIcon, TableIcon, ZapIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { schemaColors } from "@/features/connections/schema-icons.ts";
import type { Trigger } from "@/features/structure/api.ts";
import { CodeBrowser } from "@/features/structure/code-browser.tsx";
import { SourceView } from "@/features/structure/source-view.tsx";
import { cn } from "@/lib/utils.ts";

export type TriggersSectionProps = {
  /** At least one. */
  triggers: readonly Trigger[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenTable: (tableId: string) => void;
  onOpenFunction: (functionId: string) => void;
};

function moment(trigger: Trigger): string {
  return `${trigger.timing} ${trigger.events.join(" OR ")}`;
}

/** The statement of the trigger, then the function it runs, which is where the work is. */
function fullSource(trigger: Trigger): string {
  return trigger.function === null
    ? trigger.source
    : `${trigger.source};\n\n${trigger.function.source}`;
}

const arrow = <ArrowRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />;

export function TriggersSection({
  triggers,
  selectedId,
  onSelect,
  onOpenTable,
  onOpenFunction,
}: TriggersSectionProps): React.JSX.Element | null {
  const trigger = triggers.find((entry) => entry.id === selectedId) ?? triggers[0];
  if (!trigger) {
    return null;
  }
  const runs = trigger.function;

  return (
    <CodeBrowser
      label="Triggers"
      items={triggers.map((entry) => ({
        id: entry.id,
        name: entry.name,
        hint: `${moment(entry).toLowerCase()} on ${entry.tableName}`,
        icon: ZapIcon,
        color: schemaColors.trigger,
        dimmed: !entry.enabled,
      }))}
      selectedId={trigger.id}
      onSelect={onSelect}
    >
      <SourceView
        name={trigger.name}
        badge={
          trigger.enabled ? (
            <Badge variant="outline" className={schemaColors.trigger}>
              Trigger
            </Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground">
              Disabled
            </Badge>
          )
        }
        comment={null}
        facts={[]}
        source={fullSource(trigger)}
      >
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
          <Button
            size="xs"
            variant="secondary"
            className="font-mono font-normal"
            onClick={() => {
              onOpenTable(trigger.table);
            }}
          >
            <TableIcon data-icon="inline-start" className="text-muted-foreground" />
            {trigger.tableName}
          </Button>
          {arrow}
          <span className="inline-flex h-6 items-center gap-1.5 rounded-md border px-2">
            <ZapIcon aria-hidden className={cn("size-3", schemaColors.trigger)} />
            {moment(trigger)}
          </span>
          {arrow}
          {runs === null ? (
            <span className="text-muted-foreground">runs the statements below</span>
          ) : (
            <Button
              size="xs"
              variant="secondary"
              className="font-mono font-normal"
              onClick={() => {
                onOpenFunction(runs.id);
              }}
            >
              <FunctionSquareIcon data-icon="inline-start" className={schemaColors.function} />
              {runs.name}
            </Button>
          )}
        </div>
      </SourceView>
    </CodeBrowser>
  );
}
