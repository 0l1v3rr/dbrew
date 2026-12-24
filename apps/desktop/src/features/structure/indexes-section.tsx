import { Badge } from "@/components/ui/badge.tsx";
import { TableBody, TableCell, TableHead } from "@/components/ui/table.tsx";
import type { TableStructure } from "@/features/structure/api.ts";
import { MenuHead } from "@/features/structure/menu-head.tsx";
import { MenuRow } from "@/features/structure/menu-row.tsx";
import { PartMenuItems } from "@/features/structure/part-menu-items.tsx";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { StructureTable } from "@/features/structure/structure-table.tsx";

type Index = TableStructure["indexes"][number];

export type IndexesSectionProps = {
  indexes: readonly Index[];
  canAlter: boolean;
  onDrop: (index: Index) => void;
};

export function IndexesSection({
  indexes,
  canAlter,
  onDrop,
}: IndexesSectionProps): React.JSX.Element {
  const methods = indexes.some((index) => index.method !== null);

  return (
    <StructureTable aria-label="Indexes">
      <StructureHeader>
        <MenuHead />
        <TableHead>Name</TableHead>
        <TableHead>Columns</TableHead>
        <TableHead>Kind</TableHead>
        {methods && <TableHead>Method</TableHead>}
      </StructureHeader>
      <TableBody>
        {indexes.map((index) => (
          <MenuRow
            key={index.name}
            name={index.name}
            menu={
              <PartMenuItems
                name={index.name}
                noun={index.primary ? "Primary Key" : "Index"}
                canEdit={false}
                canDrop={canAlter && index.canDrop}
                onDrop={() => {
                  onDrop(index);
                }}
              />
            }
          >
            <TableCell className="pr-6">{index.name}</TableCell>
            <TableCell>{index.columns.join(", ")}</TableCell>
            <TableCell className="font-sans">
              {index.primary ? (
                <Badge className="bg-primary-key/15 text-primary-key">Primary</Badge>
              ) : index.unique ? (
                <Badge className="bg-unique-key/15 text-unique-key">Unique</Badge>
              ) : (
                <span className="text-muted-foreground">Index</span>
              )}
            </TableCell>
            {methods && <TableCell className="text-muted-foreground">{index.method}</TableCell>}
          </MenuRow>
        ))}
      </TableBody>
    </StructureTable>
  );
}
