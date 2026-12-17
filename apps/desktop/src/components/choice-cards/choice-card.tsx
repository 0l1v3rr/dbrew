import { Radio } from "@base-ui/react/radio";
import { cn } from "@/lib/utils.ts";

export type ChoiceCardProps = {
  value: string;
  label: string;
  disabled?: boolean;
  className?: string;
  onDoubleClick?: () => void;
  children: React.ReactNode;
};

export function ChoiceCard({
  value,
  label,
  disabled,
  className,
  onDoubleClick,
  children,
}: ChoiceCardProps): React.JSX.Element {
  return (
    <Radio.Root
      value={value}
      aria-label={label}
      disabled={disabled}
      onDoubleClick={onDoubleClick}
      className={cn(
        "flex flex-col items-center gap-2 rounded-xl border bg-card p-2 text-xs text-muted-foreground transition-colors outline-none hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50 data-checked:border-primary data-checked:bg-primary/10 data-checked:text-foreground data-checked:ring-1 data-checked:ring-primary data-checked:hover:bg-primary/15 data-disabled:opacity-60 data-disabled:hover:bg-card",
        className,
      )}
    >
      {children}
    </Radio.Root>
  );
}
