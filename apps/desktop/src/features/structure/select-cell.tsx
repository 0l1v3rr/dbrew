import { Checkbox } from "@/components/ui/checkbox.tsx";
import { TableCell } from "@/components/ui/table.tsx";
import { cn } from "@/lib/utils.ts";

export type SelectCellProps = {
  name: string;
  number: number;
  selected: boolean;
  onSelectedChange: (selected: boolean) => void;
};

/** The number of a row, which turns into its checkbox on hover, as in the data grid. */
export function SelectCell({
  name,
  number,
  selected,
  onSelectedChange,
}: SelectCellProps): React.JSX.Element {
  return (
    <TableCell className="relative min-w-10 border-r-0! px-0! text-center text-[11px] text-muted-foreground tabular-nums">
      <span aria-hidden className={cn("group-hover/row:opacity-0", selected && "opacity-0")}>
        {number}
      </span>
      <Checkbox
        aria-label={`Select ${name}`}
        className="absolute inset-0 m-auto opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 data-checked:opacity-100"
        checked={selected}
        onCheckedChange={onSelectedChange}
      />
    </TableCell>
  );
}
