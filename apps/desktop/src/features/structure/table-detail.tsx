import { PlusIcon, Trash2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table.tsx";
import { keyIcons } from "@/features/connections/schema-icons.ts";
import type {
  RelationSummary,
  StructureSupport,
  TableStructure,
} from "@/features/structure/api.ts";
import { MenuRow } from "@/features/structure/menu-row.tsx";
import { PartMenuItems } from "@/features/structure/part-menu-items.tsx";
import type { StructureForm } from "@/features/structure/structure-form-model.ts";
import {
  type ChangeRequest,
  formatBytes,
  totalBytes,
} from "@/features/structure/structure-model.ts";
import { RowCountButton } from "@/features/structure/row-count-button.tsx";
import { StructureSection } from "@/features/structure/structure-section.tsx";
import { StructureTable } from "@/features/structure/structure-table.tsx";
import type { RowCounts } from "@/features/table/use-row-counts.ts";

export type TableDetailProps = {
  relation: RelationSummary;
  table: TableStructure;
  /** The names of the other relations of the schema, by id, for the foreign keys. */
  names: ReadonlyMap<string, string>;
  selected: ReadonlySet<string>;
  onSelectedChange: (selected: Set<string>) => void;
  support: StructureSupport;
  counts: RowCounts;
  onEdit: (form: StructureForm) => void;
  onDrop: (request: ChangeRequest) => void;
  onOpenReference: (tableId: string) => void;
};

function information(relation: RelationSummary): [label: string, value: string][] {
  const facts: [string, string][] = [];
  const sizes: [string, number | null][] = [
    ["Data Size", relation.dataBytes],
    ["Index Size", relation.indexBytes],
    ["Total Size", totalBytes(relation)],
  ];
  for (const [label, bytes] of sizes) {
    if (bytes !== null) {
      facts.push([label, formatBytes(bytes)]);
    }
  }
  for (const property of relation.properties) {
    facts.push([property.label, property.value]);
  }
  if (relation.comment !== null) {
    facts.push(["Comment", relation.comment]);
  }
  return facts;
}

export function TableDetail({
  relation,
  table,
  names,
  selected,
  onSelectedChange,
  support,
  counts,
  onEdit,
  onDrop,
  onOpenReference,
}: TableDetailProps): React.JSX.Element {
  const chosen = table.columns.filter((column) => selected.has(column.name));
  const facts = information(relation);
  const { canAlter } = relation;
  const isTable = relation.kind === "table";

  const addButton = (label: string, form: StructureForm): React.JSX.Element => (
    <Button
      size="xs"
      variant="ghost"
      disabled={!canAlter}
      onClick={() => {
        onEdit(form);
      }}
    >
      <PlusIcon data-icon="inline-start" />
      {label}
    </Button>
  );

  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="flex flex-col gap-5 p-4">
        <StructureSection
          title="Columns"
          count={table.columns.length}
          empty="This table has no columns."
          actions={
            <>
              {chosen.length > 0 && (
                <Button
                  size="xs"
                  variant="outline"
                  disabled={!canAlter}
                  onClick={() => {
                    onDrop({
                      kind: "dropColumns",
                      table: relation,
                      columns: chosen.map((column) => column.name),
                    });
                  }}
                >
                  <Trash2Icon data-icon="inline-start" />
                  {chosen.length === 1 ? "Drop Column" : `Drop ${String(chosen.length)} Columns`}
                </Button>
              )}
              {isTable && addButton("Add Column", { kind: "addColumn", table: relation })}
            </>
          }
        >
          <StructureTable aria-label="Columns">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-8">
                  <Checkbox
                    aria-label="Select all columns"
                    checked={chosen.length > 0 && chosen.length === table.columns.length}
                    indeterminate={chosen.length > 0 && chosen.length < table.columns.length}
                    onCheckedChange={(checked) => {
                      onSelectedChange(
                        new Set(checked ? table.columns.map((column) => column.name) : []),
                      );
                    }}
                  />
                </TableHead>
                <TableHead className="w-10 text-right">#</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Nullable</TableHead>
                <TableHead>Default</TableHead>
                <TableHead>Extra</TableHead>
                <TableHead>Comment</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.columns.map((column, index) => {
                const KeyIcon = column.key === null ? null : keyIcons[column.key];
                const checked = selected.has(column.name);
                const menu = (
                  <PartMenuItems
                    name={column.name}
                    noun="Column"
                    canEdit={canAlter}
                    canDrop={canAlter}
                    onEdit={() => {
                      onEdit({ kind: "editColumn", table: relation, column });
                    }}
                    onDrop={() => {
                      onDrop({ kind: "dropColumns", table: relation, columns: [column.name] });
                    }}
                  />
                );
                return (
                  <MenuRow key={column.name} name={column.name} menu={menu} selected={checked}>
                    <TableCell>
                      <Checkbox
                        aria-label={`Select ${column.name}`}
                        checked={checked}
                        onCheckedChange={(next) => {
                          const picked = new Set(selected);
                          if (next) {
                            picked.add(column.name);
                          } else {
                            picked.delete(column.name);
                          }
                          onSelectedChange(picked);
                        }}
                      />
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground tabular-nums">
                      {index + 1}
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1.5 font-medium">
                        {column.name}
                        {KeyIcon && <KeyIcon className="size-3.5" />}
                      </span>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{column.dataType}</TableCell>
                    <TableCell className={column.nullable ? "" : "text-muted-foreground"}>
                      {column.nullable ? "Yes" : "No"}
                    </TableCell>
                    <TableCell className="max-w-64 truncate font-mono text-xs">
                      {column.default}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{column.extra}</TableCell>
                    <TableCell className="max-w-80 truncate text-muted-foreground">
                      {column.comment}
                    </TableCell>
                  </MenuRow>
                );
              })}
            </TableBody>
          </StructureTable>
        </StructureSection>
        <StructureSection
          title="Indexes"
          count={table.indexes.length}
          empty="This table has no indexes."
          actions={
            isTable &&
            addButton("Add Index", { kind: "addIndex", table: relation, structure: table })
          }
        >
          <StructureTable aria-label="Indexes">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Columns</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.indexes.map((index) => (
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
                        onDrop({ kind: "dropIndex", table: relation, index });
                      }}
                    />
                  }
                >
                  <TableCell className="font-medium">{index.name}</TableCell>
                  <TableCell className="font-mono text-xs">{index.columns.join(", ")}</TableCell>
                  <TableCell>
                    {index.primary ? (
                      <Badge variant="outline" className="text-primary-key">
                        Primary
                      </Badge>
                    ) : index.unique ? (
                      <Badge variant="outline" className="text-unique-key">
                        Unique
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground">Index</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{index.method}</TableCell>
                </MenuRow>
              ))}
            </TableBody>
          </StructureTable>
        </StructureSection>
        <StructureSection
          title="Foreign Keys"
          count={table.foreignKeys.length}
          empty="This table has no foreign keys."
          actions={
            isTable &&
            support.alter &&
            addButton("Add Foreign Key", {
              kind: "addForeignKey",
              table: relation,
              structure: table,
            })
          }
        >
          <StructureTable aria-label="Foreign keys">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Columns</TableHead>
                <TableHead>References</TableHead>
                <TableHead>On Update</TableHead>
                <TableHead>On Delete</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.foreignKeys.map((key) => {
                const name = names.get(key.references);
                const columns = key.columns.join(", ");
                return (
                  <MenuRow
                    key={`${key.name ?? ""}:${columns}:${key.references}`}
                    name={key.name ?? columns}
                    menu={
                      <PartMenuItems
                        name={key.name ?? ""}
                        noun="Foreign Key"
                        canEdit={false}
                        canDrop={canAlter && support.alter && key.name !== null}
                        onDrop={() => {
                          onDrop({ kind: "dropForeignKey", table: relation, name: key.name ?? "" });
                        }}
                      />
                    }
                  >
                    <TableCell className="font-medium">{key.name}</TableCell>
                    <TableCell className="font-mono text-xs">{columns}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {name === undefined ? (
                        key.references
                      ) : (
                        <button
                          type="button"
                          className="rounded-sm text-foreign-key outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
                          onClick={() => {
                            onOpenReference(key.references);
                          }}
                        >
                          {name}
                        </button>
                      )}{" "}
                      ({key.referencedColumns.join(", ")})
                    </TableCell>
                    <TableCell className="text-muted-foreground">{key.onUpdate}</TableCell>
                    <TableCell className="text-muted-foreground">{key.onDelete}</TableCell>
                  </MenuRow>
                );
              })}
            </TableBody>
          </StructureTable>
        </StructureSection>
        <StructureSection
          title="Checks"
          count={table.checks.length}
          empty="This table has no checks."
          actions={
            isTable &&
            support.alter &&
            addButton("Add Check", { kind: "addCheck", table: relation })
          }
        >
          <StructureTable aria-label="Checks">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Name</TableHead>
                <TableHead>Condition</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.checks.map((check) => (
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
                        onDrop({ kind: "dropCheck", table: relation, name: check.name ?? "" });
                      }}
                    />
                  }
                >
                  <TableCell className="font-medium">{check.name}</TableCell>
                  <TableCell className="font-mono text-xs whitespace-normal">
                    {check.condition}
                  </TableCell>
                </MenuRow>
              ))}
            </TableBody>
          </StructureTable>
        </StructureSection>
        <StructureSection title="Information" count={facts.length + 1} empty="">
          <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5 px-3 py-2.5 text-[13px]">
            <div className="col-span-2 grid grid-cols-subgrid">
              <dt className="text-muted-foreground">Rows</dt>
              <dd>
                <RowCountButton relation={relation} counts={counts} />
              </dd>
            </div>
            {facts.map(([label, value]) => (
              <div key={label} className="col-span-2 grid grid-cols-subgrid">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0 break-words tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </StructureSection>
      </div>
    </ScrollArea>
  );
}
