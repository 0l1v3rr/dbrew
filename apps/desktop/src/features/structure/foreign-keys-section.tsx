import { TableBody, TableCell, TableHead } from "@/components/ui/table.tsx";
import type { TableStructure } from "@/features/structure/api.ts";
import { MenuHead } from "@/features/structure/menu-head.tsx";
import { MenuRow } from "@/features/structure/menu-row.tsx";
import { PartMenuItems } from "@/features/structure/part-menu-items.tsx";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { StructureLink } from "@/features/structure/structure-link.tsx";
import { StructureTable } from "@/features/structure/structure-table.tsx";

export type ForeignKeysSectionProps = {
  foreignKeys: TableStructure["foreignKeys"];
  /** The names of the relations of the schema, by id. */
  names: ReadonlyMap<string, string>;
  canDrop: boolean;
  onDrop: (name: string) => void;
  onOpenTable: (tableId: string) => void;
};

export function ForeignKeysSection({
  foreignKeys,
  names,
  canDrop,
  onDrop,
  onOpenTable,
}: ForeignKeysSectionProps): React.JSX.Element {
  return (
    <StructureTable aria-label="Foreign keys">
      <StructureHeader>
        <MenuHead />
        <TableHead>Name</TableHead>
        <TableHead>Columns</TableHead>
        <TableHead>References</TableHead>
        <TableHead>On Update</TableHead>
        <TableHead>On Delete</TableHead>
      </StructureHeader>
      <TableBody>
        {foreignKeys.map((key) => {
          const columns = key.columns.join(", ");
          const name = names.get(key.references);
          return (
            <MenuRow
              key={`${key.name ?? ""}:${columns}:${key.references}`}
              name={key.name ?? columns}
              menu={
                <PartMenuItems
                  name={key.name ?? ""}
                  noun="Foreign Key"
                  canEdit={false}
                  canDrop={canDrop && key.name !== null}
                  onDrop={() => {
                    onDrop(key.name ?? "");
                  }}
                />
              }
            >
              <TableCell className="pr-6">{key.name}</TableCell>
              <TableCell>{columns}</TableCell>
              <TableCell>
                {name === undefined ? (
                  key.references
                ) : (
                  <StructureLink
                    className="text-foreign-key"
                    onClick={() => {
                      onOpenTable(key.references);
                    }}
                  >
                    {name}
                  </StructureLink>
                )}{" "}
                <span className="text-muted-foreground">({key.referencedColumns.join(", ")})</span>
              </TableCell>
              <TableCell className="text-muted-foreground">{key.onUpdate}</TableCell>
              <TableCell
                className={key.onDelete === "CASCADE" ? "text-warning" : "text-muted-foreground"}
              >
                {key.onDelete}
              </TableCell>
            </MenuRow>
          );
        })}
      </TableBody>
    </StructureTable>
  );
}
