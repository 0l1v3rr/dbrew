import { Checkbox } from "@/components/ui/checkbox.tsx";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table.tsx";
import { schemaIcons } from "@/features/connections/schema-icons.ts";
import type { RelationSummary } from "@/features/structure/api.ts";
import { MenuRow } from "@/features/structure/menu-row.tsx";
import { RowCountButton } from "@/features/structure/row-count-button.tsx";
import { SortHeader } from "@/features/structure/sort-header.tsx";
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

  return (
    <div className="min-h-0 flex-1 overflow-auto [&_[data-slot=table-container]]:overflow-visible">
      <StructureTable aria-label="Tables and views">
        <TableHeader className="sticky top-0 z-10 bg-background [&_th]:shadow-[inset_0_-1px_0_var(--color-border)] [&_tr]:border-0">
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-8">
              <Checkbox
                aria-label="Select all"
                checked={chosen > 0 && chosen === relations.length}
                indeterminate={chosen > 0 && chosen < relations.length}
                onCheckedChange={(checked) => {
                  onSelectedChange(new Set(checked ? relations.map((entry) => entry.id) : []));
                }}
              />
            </TableHead>
            <SortHeader label="Name" sortKey="name" {...sortable} />
            <SortHeader label="Rows" sortKey="rows" numeric {...sortable} />
            <SortHeader label="Data Size" sortKey="dataBytes" numeric {...sortable} />
            <SortHeader label="Index Size" sortKey="indexBytes" numeric {...sortable} />
            <SortHeader label="Total Size" sortKey="totalBytes" numeric {...sortable} />
            {propertyLabels.map((label) => (
              <TableHead key={label}>{label}</TableHead>
            ))}
            <TableHead>Comment</TableHead>
            <TableHead className="w-8" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {relations.map((relation) => {
            const Icon = schemaIcons[relation.kind];
            const total = totalBytes(relation);
            const checked = selected.has(relation.id);
            return (
              <MenuRow
                key={relation.id}
                name={relation.name}
                menu={menu(relation)}
                selected={checked}
              >
                <TableCell>
                  <Checkbox
                    aria-label={`Select ${relation.name}`}
                    checked={checked}
                    onCheckedChange={(next) => {
                      const ids = new Set(selected);
                      if (next) {
                        ids.add(relation.id);
                      } else {
                        ids.delete(relation.id);
                      }
                      onSelectedChange(ids);
                    }}
                  />
                </TableCell>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                    <button
                      type="button"
                      className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
                      onClick={() => {
                        onOpen(relation);
                      }}
                    >
                      {relation.name}
                    </button>
                    {relation.detail !== null && (
                      <span className="text-xs text-muted-foreground">{relation.detail}</span>
                    )}
                  </span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  <RowCountButton relation={relation} counts={counts} />
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {size(relation.dataBytes)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {size(relation.indexBytes)}
                </TableCell>
                <TableCell className="text-right tabular-nums">{size(total)}</TableCell>
                {propertyLabels.map((label) => (
                  <TableCell key={label} className="text-muted-foreground">
                    {relation.properties.find((entry) => entry.label === label)?.value}
                  </TableCell>
                ))}
                <TableCell className="max-w-80 truncate text-muted-foreground">
                  {relation.comment}
                </TableCell>
              </MenuRow>
            );
          })}
        </TableBody>
      </StructureTable>
    </div>
  );
}
