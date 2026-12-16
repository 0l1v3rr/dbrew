import { RadioGroup } from "@base-ui/react/radio-group";
import { cn } from "@/lib/utils.ts";

export type ChoiceCardGroupProps = {
  label: string;
  value: string | null;
  onValueChange: (value: string) => void;
  className?: string;
  children: React.ReactNode;
};

export function ChoiceCardGroup({
  label,
  value,
  onValueChange,
  className,
  children,
}: ChoiceCardGroupProps): React.JSX.Element {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") {
          onValueChange(next);
        }
      }}
      className={cn("grid w-full gap-3", className)}
    >
      {children}
    </RadioGroup>
  );
}
