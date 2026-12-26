import { type CellRef, type Edits, tickState } from "@/features/users/access-model.ts";
import { GrantCheckbox } from "@/features/users/grant-checkbox.tsx";

export type BulkCheckboxProps = {
  label: string;
  cells: readonly CellRef[];
  edits: Edits;
  onChange: (cells: readonly CellRef[], value: boolean) => void;
};

/** One box for many permissions: ticked when all are, a dash when some are. */
export function BulkCheckbox({
  label,
  cells,
  edits,
  onChange,
}: BulkCheckboxProps): React.JSX.Element {
  const state = tickState(cells, edits);

  return (
    <GrantCheckbox
      label={label}
      checked={state.all}
      indeterminate={state.some}
      disabled={!state.editable}
      onCheckedChange={(value) => {
        onChange(cells, value);
      }}
    />
  );
}
