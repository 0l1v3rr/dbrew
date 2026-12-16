import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import type { Engine, EngineInfo } from "@/bindings.gen.ts";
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
  if (engines.length === 0) {
    return <p className="text-sm text-muted-foreground">Engines load in the desktop app.</p>;
  }

  return (
    <RadioGroup
      aria-label="Engine"
      value={value}
      onValueChange={(next) => {
        const engine = engines.find((entry) => entry.id === next);
        if (engine) {
          onValueChange(engine.id);
        }
      }}
      className="grid grid-cols-2 gap-3 sm:grid-cols-4"
    >
      {engines.map((engine) => (
        <Radio.Root
          key={engine.id}
          value={engine.id}
          aria-label={engine.label}
          onDoubleClick={onConfirm}
          className="flex flex-col items-center gap-3 rounded-xl border bg-card px-3 py-5 text-card-foreground outline-none hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-primary data-checked:bg-primary/10"
        >
          <EngineIcon engine={engine.id} className="size-12" />
          <span className="flex flex-col items-center gap-0.5">
            <span className="text-sm font-medium">{engine.label}</span>
            <span className="text-xs text-muted-foreground">
              {engine.endpoint.kind === "server"
                ? `Server, port ${String(engine.endpoint.port)}`
                : "Local file"}
            </span>
          </span>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
