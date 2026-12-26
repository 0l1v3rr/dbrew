import { ListChecksIcon } from "lucide-react";
import { TableCell, TableRow } from "@/components/ui/table.tsx";
import {
  type CellRef,
  cellsOf,
  type Edits,
  privilegeLabel,
} from "@/features/users/access-model.ts";
import type { AccessRow, Privilege } from "@/features/users/api.ts";
import { BulkCheckbox } from "@/features/users/bulk-checkbox.tsx";
import { PermissionNameCell } from "@/features/users/permission-name-cell.tsx";

export type AllTablesRowProps = {
  label: string;
  /** The tables the row stands for. */
  rows: readonly AccessRow[];
  privileges: readonly Privilege[];
  edits: Edits;
  onChange: (cells: readonly CellRef[], value: boolean) => void;
};

/** Ticks a permission on every table below, for an engine that grants it on one after the other. */
export function AllTablesRow({
  label,
  rows,
  privileges,
  edits,
  onChange,
}: AllTablesRowProps): React.JSX.Element {
  const cells = cellsOf(rows);

  return (
    <TableRow className="group/row">
      <PermissionNameCell
        icon={<ListChecksIcon aria-hidden />}
        name={label}
        detail={rows.length.toLocaleString("en-US")}
      />
      <TableCell>
        <BulkCheckbox label={`All for ${label}`} cells={cells} edits={edits} onChange={onChange} />
      </TableCell>
      {privileges.map((privilege) => {
        const column = cells.filter(({ cell }) => cell.privilege === privilege.name);
        return (
          <TableCell key={privilege.name}>
            {column.length > 0 && (
              <BulkCheckbox
                label={`${privilegeLabel(privilege.name)} for ${label}`}
                cells={column}
                edits={edits}
                onChange={onChange}
              />
            )}
          </TableCell>
        );
      })}
      <TableCell />
    </TableRow>
  );
}
