import { useCallback } from "react";
import { TableBody, TableHead } from "@/components/ui/table.tsx";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { StructureTable } from "@/features/structure/structure-table.tsx";
import {
  type CellRef,
  cellsOf,
  type Edits,
  isTableRow,
  privilegeLabel,
  rowKey,
  withAll,
} from "@/features/users/access-model.ts";
import { AllTablesRow } from "@/features/users/all-tables-row.tsx";
import type { AccessGrid, AccessRow } from "@/features/users/api.ts";
import { BulkCheckbox } from "@/features/users/bulk-checkbox.tsx";
import { PermissionRow, type RowSubject } from "@/features/users/permission-row.tsx";

export type PermissionGridProps = {
  grid: AccessGrid;
  subject: RowSubject;
  /** Shows only the users or tables with this in their name. */
  search: string;
  edits: Edits;
  onEditsChange: (update: (edits: Edits) => Edits) => void;
};

/** A box for every permission: users down the side for a table, places for a user. */
export function PermissionGrid({
  grid,
  subject,
  search,
  edits,
  onEditsChange,
}: PermissionGridProps): React.JSX.Element {
  const needle = search.trim().toLowerCase();
  const byTable = subject === "places";
  const shown = grid.rows.filter(
    (row) => (byTable && !isTableRow(row)) || row.name.toLowerCase().includes(needle),
  );
  const wider = byTable ? shown.filter((row) => !isTableRow(row)) : [];
  const listed = byTable ? shown.filter(isTableRow) : shown;

  // One click must not reach past the schema that is open, into every database of the server.
  const everything = cellsOf(shown.filter((row) => row.target.kind !== "server"));

  const change = useCallback(
    (cells: readonly CellRef[], value: boolean) => {
      onEditsChange((current) => withAll(current, cells, value));
    },
    [onEditsChange],
  );

  const toRow = (row: AccessRow): React.JSX.Element => {
    const key = rowKey(row);
    return (
      <PermissionRow
        key={key}
        row={row}
        subject={subject}
        privileges={grid.privileges}
        edits={edits.get(key)}
        onChange={change}
      />
    );
  };

  return (
    <StructureTable aria-label="Permissions">
      <StructureHeader>
        <TableHead className="left-0 z-20!">{byTable ? "On" : "User"}</TableHead>
        <TableHead>
          <span className="flex items-center justify-center gap-1.5">
            <BulkCheckbox
              label="All Permissions"
              cells={everything}
              edits={edits}
              onChange={change}
            />
            All
          </span>
        </TableHead>
        {grid.privileges.map((privilege) => (
          <TableHead key={privilege.name} title={privilege.hint} className="text-center">
            {privilegeLabel(privilege.name)}
          </TableHead>
        ))}
      </StructureHeader>
      <TableBody>
        {wider.map(toRow)}
        {/* Where a grant on the schema covers its tables, the engine has a row for that. */}
        {byTable && grid.gate !== null && listed.length > 1 && (
          <AllTablesRow
            label={needle === "" ? "All Tables" : "All Matches"}
            rows={listed}
            privileges={grid.privileges}
            edits={edits}
            onChange={change}
          />
        )}
        {listed.map(toRow)}
      </TableBody>
    </StructureTable>
  );
}
