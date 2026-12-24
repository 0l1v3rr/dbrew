import { TableBody, TableCell, TableHead } from "@/components/ui/table.tsx";
import { dataColors, dataIcons, keyIcons } from "@/features/connections/schema-icons.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import { EnumValues } from "@/features/structure/enum-values.tsx";
import { MenuHead } from "@/features/structure/menu-head.tsx";
import { MenuRow } from "@/features/structure/menu-row.tsx";
import { PartMenuItems } from "@/features/structure/part-menu-items.tsx";
import { SelectCell } from "@/features/structure/select-cell.tsx";
import { SelectHead } from "@/features/structure/select-head.tsx";
import type { TableColumn } from "@/features/structure/structure-form-model.ts";
import { SqlText } from "@/features/structure/sql-text.tsx";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { shortType } from "@/features/structure/structure-model.ts";
import { StructureTable } from "@/features/structure/structure-table.tsx";
import { cn } from "@/lib/utils.ts";

export type ColumnsSectionProps = {
  columns: readonly TableColumn[];
  /** The columns in the schema tree, for the icon and color of their type. */
  nodes: readonly SchemaNode[];
  canAlter: boolean;
  selected: ReadonlySet<string>;
  onSelectedChange: (selected: Set<string>) => void;
  onEdit: (column: TableColumn) => void;
  onDrop: (columns: string[]) => void;
};

export function ColumnsSection({
  columns,
  nodes,
  canAlter,
  selected,
  onSelectedChange,
  onEdit,
  onDrop,
}: ColumnsSectionProps): React.JSX.Element {
  const kinds = new Map(nodes.map((node) => [node.label, node.data ?? "other"]));
  const chosen = columns.filter((column) => selected.has(column.name)).length;
  // A column of the table that would be empty from top to bottom only takes space.
  const has = (key: "default" | "extra" | "comment"): boolean =>
    columns.some((column) => column[key] !== null);
  const shown = { default: has("default"), extra: has("extra"), comment: has("comment") };

  return (
    <StructureTable aria-label="Columns">
      <StructureHeader>
        <SelectHead
          label="Select all columns"
          selected={chosen}
          total={columns.length}
          onSelectAll={(all) => {
            onSelectedChange(new Set(all ? columns.map((column) => column.name) : []));
          }}
        />
        <MenuHead />
        <TableHead>Name</TableHead>
        <TableHead>Type</TableHead>
        <TableHead>Nullable</TableHead>
        {shown.default && <TableHead>Default</TableHead>}
        {shown.extra && <TableHead>Extra</TableHead>}
        {shown.comment && <TableHead>Comment</TableHead>}
      </StructureHeader>
      <TableBody>
        {columns.map((column, index) => {
          const kind = kinds.get(column.name) ?? "other";
          const Icon = column.key === null ? dataIcons[kind] : keyIcons[column.key];
          return (
            <MenuRow
              key={column.name}
              name={column.name}
              selected={selected.has(column.name)}
              menu={
                <PartMenuItems
                  name={column.name}
                  noun="Column"
                  canEdit={canAlter}
                  canDrop={canAlter}
                  onEdit={() => {
                    onEdit(column);
                  }}
                  onDrop={() => {
                    onDrop([column.name]);
                  }}
                />
              }
              lead={
                <SelectCell
                  name={column.name}
                  number={index + 1}
                  selected={selected.has(column.name)}
                  onSelectedChange={(next) => {
                    const picked = new Set(selected);
                    if (next) {
                      picked.add(column.name);
                    } else {
                      picked.delete(column.name);
                    }
                    onSelectedChange(picked);
                  }}
                />
              }
            >
              <TableCell>
                <span className="flex items-center gap-2 pr-4">
                  <Icon className={cn("size-3.5 shrink-0", dataColors[kind])} />
                  {column.name}
                </span>
              </TableCell>
              <TableCell className={dataColors[kind]}>
                <span className="flex items-center gap-1">
                  {shortType(column.dataType, column.values)}
                  {column.values && <EnumValues column={column.name} values={column.values} />}
                </span>
              </TableCell>
              <TableCell className={column.nullable ? "" : "text-muted-foreground"}>
                {column.nullable ? "Yes" : "No"}
              </TableCell>
              {shown.default && (
                <TableCell className="max-w-72 truncate" title={column.default ?? undefined}>
                  {column.default !== null && <SqlText>{column.default}</SqlText>}
                </TableCell>
              )}
              {shown.extra && (
                <TableCell className="text-muted-foreground">{column.extra}</TableCell>
              )}
              {shown.comment && (
                <TableCell
                  className="max-w-md truncate font-sans text-muted-foreground"
                  title={column.comment ?? undefined}
                >
                  {column.comment}
                </TableCell>
              )}
            </MenuRow>
          );
        })}
      </TableBody>
    </StructureTable>
  );
}
