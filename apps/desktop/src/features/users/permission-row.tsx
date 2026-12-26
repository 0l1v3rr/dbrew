import {
  DatabaseIcon,
  EyeIcon,
  FolderIcon,
  ServerIcon,
  TableIcon,
  TablePropertiesIcon,
  UserIcon,
  UsersIcon,
} from "lucide-react";
import { memo } from "react";
import { TableCell, TableRow } from "@/components/ui/table.tsx";
import {
  type CellRef,
  cellsOf,
  noEdits,
  rowKey,
  type RowEdits,
} from "@/features/users/access-model.ts";
import type { AccessRow, Privilege } from "@/features/users/api.ts";
import { BulkCheckbox } from "@/features/users/bulk-checkbox.tsx";
import { PermissionCell } from "@/features/users/permission-cell.tsx";
import { PermissionNameCell } from "@/features/users/permission-name-cell.tsx";

/** What the rows of a grid are: the users of one table, or the places of one user. */
export type RowSubject = "users" | "places";

export type PermissionRowProps = {
  row: AccessRow;
  subject: RowSubject;
  privileges: readonly Privilege[];
  edits: RowEdits | undefined;
  onChange: (cells: readonly CellRef[], value: boolean) => void;
};

const rowIcons = {
  user: UserIcon,
  role: UsersIcon,
  server: ServerIcon,
  database: DatabaseIcon,
  schema: FolderIcon,
  futureTables: TablePropertiesIcon,
  table: TableIcon,
  view: EyeIcon,
};

function iconOf(row: AccessRow, subject: RowSubject): keyof typeof rowIcons {
  if (subject === "users") {
    return row.detail === "Role" || row.detail === "Everybody" ? "role" : "user";
  }
  return row.detail === "View" ? "view" : row.target.kind;
}

function PermissionRowView({
  row,
  subject,
  privileges,
  edits,
  onChange,
}: PermissionRowProps): React.JSX.Element {
  const Icon = rowIcons[iconOf(row, subject)];

  return (
    <TableRow className="group/row">
      <PermissionNameCell icon={<Icon aria-hidden />} name={row.name} detail={row.detail} />
      <TableCell>
        <BulkCheckbox
          label={`All for ${row.name}`}
          cells={cellsOf([row])}
          edits={edits ? new Map([[rowKey(row), edits]]) : noEdits}
          onChange={onChange}
        />
      </TableCell>
      {privileges.map((privilege) => {
        const cell = row.cells.find((entry) => entry.privilege === privilege.name);
        return cell ? (
          <PermissionCell
            key={privilege.name}
            name={row.name}
            cell={cell}
            edits={edits}
            onChange={(value) => {
              onChange([{ row, cell }], value);
            }}
          />
        ) : (
          <TableCell key={privilege.name} />
        );
      })}
      <TableCell />
    </TableRow>
  );
}

/** Memoized: a schema has hundreds of tables with a box for every permission. */
export const PermissionRow = memo(PermissionRowView);
