import { RowActionsMenu } from "@/components/row-actions-menu.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table.tsx";
import { schemaIcons } from "@/features/connections/schema-icons.ts";
import type { RelationSummary } from "@/features/structure/api.ts";
import { SortHeader } from "@/features/structure/sort-header.tsx";
import {
  formatBytes,
  formatRows,
  type RelationSort,
  type SortKey,
  totalBytes,
} from "@/features/structure/structure-model.ts";
import { StructureTable } from "@/features/structure/structure-table.tsx";

export type RelationListProps = {
  relations: readonly RelationSummary[];
  propertyLabels: readonly string[];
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
              <ContextMenu key={relation.id}>
                <ContextMenuTrigger
                  render={
                    <TableRow
                      data-state={checked ? "selected" : undefined}
                      className="group/row data-popup-open:bg-muted/50 data-[state=selected]:bg-primary/10"
                    />
                  }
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
                    {relation.rows === null ? "" : formatRows(relation.rows)}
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
                  <TableCell className="py-0">
                    <RowActionsMenu label={`Actions for ${relation.name}`}>
                      {menu(relation)}
                    </RowActionsMenu>
                  </TableCell>
                </ContextMenuTrigger>
                <ContextMenuContent className="min-w-48">{menu(relation)}</ContextMenuContent>
              </ContextMenu>
            );
          })}
        </TableBody>
      </StructureTable>
    </div>
  );
}
