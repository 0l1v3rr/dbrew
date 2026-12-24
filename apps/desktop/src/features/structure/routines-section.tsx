import { FunctionSquareIcon, SquareTerminalIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { schemaColors } from "@/features/connections/schema-icons.ts";
import type { Routine } from "@/features/structure/api.ts";
import { CodeBrowser } from "@/features/structure/code-browser.tsx";
import { SourceView } from "@/features/structure/source-view.tsx";

export type RoutinesSectionProps = {
  /** At least one. */
  routines: readonly Routine[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

function hint(routine: Routine): string {
  const returns = routine.returns === null ? "procedure" : `returns ${routine.returns}`;
  return routine.arguments === "" ? returns : `(${routine.arguments}) ${returns}`;
}

export function RoutinesSection({
  routines,
  selectedId,
  onSelect,
}: RoutinesSectionProps): React.JSX.Element | null {
  const routine = routines.find((entry) => entry.id === selectedId) ?? routines[0];
  if (!routine) {
    return null;
  }

  return (
    <CodeBrowser
      label="Functions"
      items={routines.map((entry) => ({
        id: entry.id,
        name: entry.name,
        hint: hint(entry),
        icon: entry.kind === "procedure" ? SquareTerminalIcon : FunctionSquareIcon,
        color: schemaColors[entry.kind],
      }))}
      selectedId={routine.id}
      onSelect={onSelect}
    >
      <SourceView
        name={routine.name}
        badge={
          <Badge variant="outline" className={schemaColors[routine.kind]}>
            {routine.kind === "procedure" ? "Procedure" : "Function"}
          </Badge>
        }
        comment={routine.comment}
        facts={[{ label: "Language", value: routine.language }, ...routine.properties]}
        source={routine.source}
      >
        <p className="font-mono text-xs break-words">
          <span className="text-muted-foreground">(</span>
          {routine.arguments}
          <span className="text-muted-foreground">)</span>
          {routine.returns !== null && (
            <>
              <span className="text-muted-foreground"> returns </span>
              <span className="text-syntax-type">{routine.returns}</span>
            </>
          )}
        </p>
      </SourceView>
    </CodeBrowser>
  );
}
