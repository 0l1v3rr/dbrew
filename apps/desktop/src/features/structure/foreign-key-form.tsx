import { ArrowRightIcon, PlusIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import type { ReferentialAction } from "@/bindings.gen.ts";
import { FormField } from "@/components/form-field.tsx";
import { NameCombobox } from "@/components/name-combobox.tsx";
import { SelectField } from "@/components/select-field.tsx";
import { TextField } from "@/components/text-field.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import type { SchemaNode } from "@/features/connections/types.ts";
import type { RelationSummary, TableStructure } from "@/features/structure/api.ts";
import {
  StructureFormDialog,
  type StructureFormContext,
} from "@/features/structure/structure-form-dialog.tsx";
import {
  addForeignKeyChange,
  type KeyPair,
  keyTargets,
  pairsFor,
  suggestName,
} from "@/features/structure/structure-form-model.ts";

export type ForeignKeyFormProps = StructureFormContext & {
  table: RelationSummary;
  structure: TableStructure;
  schema: readonly SchemaNode[];
};

const actions: { value: ReferentialAction; label: string }[] = [
  { value: "noAction", label: "No Action: refuse it" },
  { value: "restrict", label: "Restrict: refuse it at once" },
  { value: "cascade", label: "Cascade: do the same here" },
  { value: "setNull", label: "Set Null: empty the columns" },
  { value: "setDefault", label: "Set Default: use the default" },
];

const noPairs: KeyPair[] = [{ column: null, references: null }];

export function ForeignKeyForm({
  table,
  structure,
  schema,
  ...context
}: ForeignKeyFormProps): React.JSX.Element {
  const targets = useMemo(() => keyTargets(schema), [schema]);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [pairs, setPairs] = useState(noPairs);
  const [onUpdate, setOnUpdate] = useState<ReferentialAction>("noAction");
  const [onDelete, setOnDelete] = useState<ReferentialAction>("noAction");
  const [typedName, setTypedName] = useState<string | null>(null);
  const target = targets.find((entry) => entry.id === targetId) ?? null;
  const name =
    typedName ??
    suggestName(
      table.name,
      pairs.map((pair) => pair.column),
      "fkey",
    );
  const change = useMemo(
    () => addForeignKeyChange(table.id, target, name, pairs, onUpdate, onDelete),
    [table.id, target, name, pairs, onUpdate, onDelete],
  );
  const columns = structure.columns.map((column) => column.name);

  const update = (index: number, next: Partial<KeyPair>): void => {
    setPairs((current) =>
      current.map((pair, position) => (position === index ? { ...pair, ...next } : pair)),
    );
  };
  const rule =
    (set: (action: ReferentialAction) => void) =>
    (next: string): void => {
      const picked = actions.find((entry) => entry.value === next);
      if (picked) {
        set(picked.value);
      }
    };

  return (
    <StructureFormDialog
      {...context}
      title="Add Foreign Key"
      description={`Columns of ${table.name} that point to a row of another table.`}
      actionLabel="Add Foreign Key"
      change={change}
      hint="Pick a table and the columns to see the SQL."
    >
      <FormField id="key-table" label="References">
        <NameCombobox
          id="key-table"
          label="References"
          placeholder="Pick a table"
          empty="No tables found."
          className="h-9 flex-none"
          names={targets.map((entry) => entry.label)}
          value={target?.label ?? null}
          onValueChange={(label) => {
            const next = targets.find((entry) => entry.label === label);
            if (next) {
              setTargetId(next.id);
              setPairs((current) => pairsFor(next, current));
            }
          }}
        />
      </FormField>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Columns</h3>
        <ul className="flex flex-col gap-1.5">
          {pairs.map((pair, index) => (
            <li key={`${targetId ?? ""}:${String(index)}`} className="flex items-center gap-1.5">
              <NameCombobox
                label={`Column ${String(index + 1)}`}
                placeholder="Column"
                empty="No columns found."
                className="h-8"
                names={columns}
                value={pair.column}
                onValueChange={(column) => {
                  update(index, { column });
                }}
              />
              <ArrowRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <NameCombobox
                label={`Referenced Column ${String(index + 1)}`}
                placeholder="Referenced column"
                empty={target ? "No columns found." : "Pick a table first."}
                className="h-8"
                names={target?.columns ?? []}
                value={pair.references}
                onValueChange={(references) => {
                  update(index, { references });
                }}
              />
              <TooltipIconButton
                type="button"
                label={`Remove Column ${String(index + 1)}`}
                className="text-muted-foreground hover:text-destructive"
                disabled={pairs.length === 1}
                onClick={() => {
                  setPairs((current) => current.filter((_, position) => position !== index));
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
          onClick={() => {
            setPairs((current) => [...current, ...noPairs]);
          }}
        >
          <PlusIcon data-icon="inline-start" />
          Add Column
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          id="key-on-delete"
          label="When the Row Is Deleted"
          items={actions}
          value={onDelete}
          onValueChange={rule(setOnDelete)}
        />
        <SelectField
          id="key-on-update"
          label="When Its Key Changes"
          items={actions}
          value={onUpdate}
          onValueChange={rule(setOnUpdate)}
        />
      </div>
      <TextField
        id="key-name"
        label="Name"
        className="[&_input]:font-mono"
        value={name}
        onValueChange={setTypedName}
      />
    </StructureFormDialog>
  );
}
