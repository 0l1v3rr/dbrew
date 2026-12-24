import { ListIcon } from "lucide-react";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";

export type EnumValuesProps = {
  column: string;
  values: readonly string[];
};

/** A small button next to a type that lists the values it allows. */
export function EnumValues({ column, values }: EnumValuesProps): React.JSX.Element {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <TooltipIconButton
            label={`Values of ${column}`}
            side="right"
            size="icon-xs"
            className="text-muted-foreground"
          />
        }
      >
        <ListIcon />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto min-w-48 gap-2 p-3">
        <PopoverHeader>
          <PopoverTitle className="text-xs text-muted-foreground">
            {values.length === 1 ? "1 value" : `${String(values.length)} values`}
          </PopoverTitle>
        </PopoverHeader>
        <ScrollArea className="[&>[data-slot=scroll-area-viewport]]:max-h-72">
          <ol className="flex flex-col gap-1 pr-3 font-mono text-[13px]">
            {values.map((value, index) => (
              <li key={value} className="flex gap-3">
                <span className="w-5 text-right text-[11px] leading-5 text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <span className="text-syntax-string">{value}</span>
              </li>
            ))}
          </ol>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
