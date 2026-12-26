import { TableCell } from "@/components/ui/table.tsx";
import {
  describeCell,
  isEditable,
  isTicked,
  privilegeLabel,
  type RowEdits,
} from "@/features/users/access-model.ts";
import type { AccessCell } from "@/features/users/api.ts";
import { GrantCheckbox } from "@/features/users/grant-checkbox.tsx";
import { cn } from "@/lib/utils.ts";

export type PermissionCellProps = {
  /** What the permission is on, or whose it is. */
  name: string;
  cell: AccessCell;
  edits: RowEdits | undefined;
  onChange: (value: boolean) => void;
};

/** One permission. A tick that cannot be changed comes from somewhere else, which it says. */
export function PermissionCell({
  name,
  cell,
  edits,
  onChange,
}: PermissionCellProps): React.JSX.Element {
  const note = describeCell(cell);

  return (
    <TableCell title={note} className={cn(edits?.has(cell.privilege) && "bg-warning/15")}>
      <GrantCheckbox
        label={`${privilegeLabel(cell.privilege)} for ${name}`}
        description={note}
        checked={isTicked(cell, edits)}
        disabled={!isEditable(cell)}
        onCheckedChange={onChange}
      />
    </TableCell>
  );
}
