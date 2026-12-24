import { PlusIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { NameCombobox } from "@/components/name-combobox.tsx";
import { SelectField } from "@/components/select-field.tsx";
import { TextField } from "@/components/text-field.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import type {
  RelationSummary,
  StructureSupport,
  TableStructure,
} from "@/features/structure/api.ts";
import {
  StructureFormDialog,
  type StructureFormContext,
} from "@/features/structure/structure-form-dialog.tsx";
import {
  addIndexChange,
  type IndexKind,
  suggestName,
} from "@/features/structure/structure-form-model.ts";

export type IndexFormProps = StructureFormContext & {
  table: RelationSummary;
  structure: TableStructure;
  support: StructureSupport;
};

const kinds: { value: IndexKind; label: string; description: string }[] = [
  { value: "index", label: "Index", description: "Finds rows by these columns faster." },
  {
    value: "unique",
    label: "Unique",
    description: "Finds rows faster, and no two rows may have the same values here.",
  },
  {
    value: "primary",
    label: "Primary Key",
    description: "What tells the rows of the table apart. The columns do not take NULL.",
  },
];

export function IndexForm({
  table,
  structure,
  support,
  ...context
}: IndexFormProps): React.JSX.Element {
  const [kind, setKind] = useState<IndexKind>("index");
  const [columns, setColumns] = useState<(string | null)[]>([null]);
  const [typedName, setTypedName] = useState<string | null>(null);
  const name = typedName ?? suggestName(table.name, columns, kind === "unique" ? "key" : "idx");
  const change = useMemo(
    () => addIndexChange(table.id, kind, name, columns),
    [table.id, kind, name, columns],
  );
  const names = structure.columns.map((column) => column.name);
  const offered = kinds.filter(
    (entry) =>
      entry.value !== "primary" ||
      (support.alter && !structure.indexes.some((index) => index.primary)),
  );

  return (
    <StructureFormDialog
      {...context}
      title="Add Index"
      description={`A new index on ${table.name}. On a large table this can take a while.`}
      actionLabel="Add Index"
      change={change}
      hint="Pick a column to see the SQL."
    >
      <SelectField
        id="index-kind"
        label="Kind"
        items={offered}
        value={kind}
        description={kinds.find((entry) => entry.value === kind)?.description}
        onValueChange={(next) => {
          const picked = kinds.find((entry) => entry.value === next);
          if (picked) {
            setKind(picked.value);
          }
        }}
      />
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Columns</h3>
        <ul className="flex flex-col gap-1.5">
          {columns.map((column, index) => (
            <li key={`${String(index)}:${column ?? ""}`} className="flex items-center gap-1.5">
              <NameCombobox
                label={`Column ${String(index + 1)}`}
                placeholder="Pick a column"
                empty="No columns found."
                className="h-8"
                names={names.filter((entry) => entry === column || !columns.includes(entry))}
                value={column}
                onValueChange={(next) => {
                  setColumns((current) =>
                    current.map((entry, position) => (position === index ? next : entry)),
                  );
                }}
              />
              <TooltipIconButton
                type="button"
                label={`Remove Column ${String(index + 1)}`}
                className="text-muted-foreground hover:text-destructive"
                disabled={columns.length === 1}
                onClick={() => {
                  setColumns((current) => current.filter((_, position) => position !== index));
                }}
              >
                <XIcon />
              </TooltipIconButton>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="self-start"
          disabled={columns.length >= names.length || columns.includes(null)}
          onClick={() => {
            setColumns((current) => [...current, null]);
          }}
        >
          <PlusIcon data-icon="inline-start" />
          Add Column
        </Button>
      </div>
      {kind !== "primary" && (
        <TextField
          id="index-name"
          label="Name"
          className="[&_input]:font-mono"
          value={name}
          onValueChange={setTypedName}
        />
      )}
    </StructureFormDialog>
  );
}
