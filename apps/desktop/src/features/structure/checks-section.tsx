import { TableBody, TableCell, TableHead } from "@/components/ui/table.tsx";
import type { TableStructure } from "@/features/structure/api.ts";
import { MenuHead } from "@/features/structure/menu-head.tsx";
import { MenuRow } from "@/features/structure/menu-row.tsx";
import { PartMenuItems } from "@/features/structure/part-menu-items.tsx";
import { SqlText } from "@/features/structure/sql-text.tsx";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { StructureTable } from "@/features/structure/structure-table.tsx";

export type ChecksSectionProps = {
  checks: TableStructure["checks"];
  canAlter: boolean;
  onDrop: (name: string) => void;
};

export function ChecksSection({ checks, canAlter, onDrop }: ChecksSectionProps): React.JSX.Element {
  const named = checks.some((check) => check.name !== null);

  return (
    <StructureTable aria-label="Checks">
      <StructureHeader>
        <MenuHead />
        {named && <TableHead>Name</TableHead>}
        <TableHead>Condition</TableHead>
      </StructureHeader>
      <TableBody>
        {checks.map((check) => (
          <MenuRow
            key={`${check.name ?? ""}:${check.condition}`}
            name={check.name ?? check.condition}
            menu={
              <PartMenuItems
                name={check.name ?? ""}
                noun="Check"
                canEdit={false}
                canDrop={canAlter && check.canDrop && check.name !== null}
                onDrop={() => {
                  onDrop(check.name ?? "");
                }}
              />
            }
          >
            {named && <TableCell className="pr-6">{check.name}</TableCell>}
            <TableCell className="max-w-3xl truncate" title={check.condition}>
              <SqlText>{check.condition}</SqlText>
            </TableCell>
          </MenuRow>
        ))}
      </TableBody>
    </StructureTable>
  );
}
