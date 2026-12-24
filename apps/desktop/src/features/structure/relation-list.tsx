import { TableBody, TableCell, TableHead } from "@/components/ui/table.tsx";
import { schemaIcons } from "@/features/connections/schema-icons.ts";
import type { RelationSummary } from "@/features/structure/api.ts";
import { MenuHead } from "@/features/structure/menu-head.tsx";
import { MenuRow } from "@/features/structure/menu-row.tsx";
import { RowCount } from "@/features/structure/row-count.tsx";
import { SelectCell } from "@/features/structure/select-cell.tsx";
import { SelectHead } from "@/features/structure/select-head.tsx";
import { SortHeader } from "@/features/structure/sort-header.tsx";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { StructureLink } from "@/features/structure/structure-link.tsx";
import {
  formatBytes,
  type RelationSort,
  type SortKey,
  totalBytes,
} from "@/features/structure/structure-model.ts";
import { StructureTable } from "@/features/structure/structure-table.tsx";
import type { RowCounts } from "@/features/table/use-row-counts.ts";

export type RelationListProps = {
  relations: readonly RelationSummary[];
  propertyLabels: readonly string[];
  counts: RowCounts;
  sort: RelationSort;
  selected: ReadonlySet<string>;
  onSort: (key: SortKey) => void;
  onSelectedChange: (selected: Set<string>) => void;
  onOpen: (relation: RelationSummary) => void;
  menu: (relation: RelationSummary) => React.ReactNode;
};

function size(bytes: number | null): string {
  return bytes === null ? "" : formatBytes(bytes);
}

export function RelationList({
  relations,
  propertyLabels,
  counts,
  sort,
  selected,
  onSort,
  onSelectedChange,
  onOpen,
  menu,
}: RelationListProps): React.JSX.Element {
  const chosen = relations.filter((relation) => selected.has(relation.id)).length;
  const sortable = { sort, onSort };
  const sized = relations.some((relation) => totalBytes(relation) !== null);
  const commented = relations.some((relation) => relation.comment !== null);

  return (
    <StructureTable aria-label="Tables and views">
      <StructureHeader>
        <SelectHead
          label="Select all"
          selected={chosen}
          total={relations.length}
          onSelectAll={(all) => {
            onSelectedChange(new Set(all ? relations.map((entry) => entry.id) : []));
          }}
        />
        <MenuHead />
        <SortHeader label="Name" sortKey="name" {...sortable} />
        <SortHeader label="Rows" sortKey="rows" numeric {...sortable} />
        {sized && (
          <>
            <SortHeader label="Data Size" sortKey="dataBytes" numeric {...sortable} />
            <SortHeader label="Index Size" sortKey="indexBytes" numeric {...sortable} />
            <SortHeader label="Total Size" sortKey="totalBytes" numeric {...sortable} />
          </>
        )}
        {propertyLabels.map((label) => (
          <TableHead key={label}>{label}</TableHead>
        ))}
        {commented && <TableHead>Comment</TableHead>}
      </StructureHeader>
      <TableBody>
        {relations.map((relation, index) => {
          const Icon = schemaIcons[relation.kind];
          return (
            <MenuRow
              key={relation.id}
              name={relation.name}
              menu={menu(relation)}
              selected={selected.has(relation.id)}
              lead={
                <SelectCell
                  name={relation.name}
                  number={index + 1}
                  selected={selected.has(relation.id)}
                  onSelectedChange={(next) => {
                    const ids = new Set(selected);
                    if (next) {
                      ids.add(relation.id);
                    } else {
                      ids.delete(relation.id);
                    }
                    onSelectedChange(ids);
                  }}
                />
              }
            >
              <TableCell>
                <span className="flex items-center gap-2 pr-4">
                  <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                  <StructureLink
                    onClick={() => {
                      onOpen(relation);
                    }}
                  >
                    {relation.name}
                  </StructureLink>
                  {relation.detail !== null && (
                    <span className="font-sans text-xs text-muted-foreground">
                      {relation.detail}
                    </span>
                  )}
                </span>
              </TableCell>
              <TableCell className="text-right">
                <RowCount relation={relation} counts={counts} />
              </TableCell>
              {sized && (
                <>
                  <TableCell className="text-right">{size(relation.dataBytes)}</TableCell>
                  <TableCell className="text-right">{size(relation.indexBytes)}</TableCell>
                  <TableCell className="text-right">{size(totalBytes(relation))}</TableCell>
                </>
              )}
              {propertyLabels.map((label) => (
                <TableCell key={label} className="text-muted-foreground">
                  {relation.properties.find((entry) => entry.label === label)?.value}
                </TableCell>
              ))}
              {commented && (
                <TableCell
                  className="max-w-md truncate font-sans text-muted-foreground"
                  title={relation.comment ?? undefined}
                >
                  {relation.comment}
                </TableCell>
              )}
            </MenuRow>
          );
        })}
      </TableBody>
    </StructureTable>
  );
}
