import type { Engine, EngineInfo } from "@/bindings.gen.ts";
import { ChoiceCard } from "@/components/choice-cards/choice-card.tsx";
import { ChoiceCardGroup } from "@/components/choice-cards/choice-card-group.tsx";
import { ComingSoonBadge } from "@/components/coming-soon-badge.tsx";
import { EngineIcon } from "@/components/engine-icon.tsx";

export type EnginePickerProps = {
  engines: EngineInfo[];
  value: Engine | null;
  onValueChange: (engine: Engine) => void;
  onConfirm: () => void;
};

export function EnginePicker({
  engines,
  value,
  onValueChange,
  onConfirm,
}: EnginePickerProps): React.JSX.Element {
  return (
    <ChoiceCardGroup
      label="Engine"
      value={value}
      onValueChange={(next) => {
        const engine = engines.find((entry) => entry.id === next);
        if (engine) {
          onValueChange(engine.id);
        }
      }}
      className="grid-cols-2 sm:grid-cols-4"
    >
      {engines.map((engine) => (
        <ChoiceCard
          key={engine.id}
          value={engine.id}
          label={engine.label}
          disabled={engine.comingSoon}
          onDoubleClick={onConfirm}
          className="relative gap-3 px-3 pt-8 pb-5"
        >
          {engine.comingSoon && <ComingSoonBadge className="absolute top-2 right-2" />}
          <EngineIcon engine={engine.id} className="size-12" />
          <span className="flex flex-col items-center gap-0.5">
            <span className="text-sm font-medium text-foreground">{engine.label}</span>
            <span>
              {engine.endpoint.kind === "server"
                ? `Server, port ${String(engine.endpoint.defaultPort)}`
                : "Local file"}
            </span>
          </span>
        </ChoiceCard>
      ))}
    </ChoiceCardGroup>
  );
}
