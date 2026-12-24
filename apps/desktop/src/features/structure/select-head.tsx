import { Checkbox } from "@/components/ui/checkbox.tsx";
import { TableHead } from "@/components/ui/table.tsx";

export type SelectHeadProps = {
  label: string;
  selected: number;
  total: number;
  onSelectAll: (all: boolean) => void;
};

export function SelectHead({
  label,
  selected,
  total,
  onSelectAll,
}: SelectHeadProps): React.JSX.Element {
  return (
    <TableHead className="min-w-10 border-r-0! px-0!">
      <Checkbox
        aria-label={label}
        className="mx-auto"
        checked={selected > 0 && selected === total}
        indeterminate={selected > 0 && selected < total}
        onCheckedChange={onSelectAll}
      />
    </TableHead>
  );
}
