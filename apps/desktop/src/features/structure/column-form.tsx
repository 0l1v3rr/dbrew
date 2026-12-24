import { useMemo, useState } from "react";
import { FormField } from "@/components/form-field.tsx";
import { SuggestInput } from "@/components/suggest-input.tsx";
import { SwitchField } from "@/components/switch-field.tsx";
import { TextField } from "@/components/text-field.tsx";
import type { RelationSummary, StructureSupport } from "@/features/structure/api.ts";
import {
  StructureFormDialog,
  type StructureFormContext,
} from "@/features/structure/structure-form-dialog.tsx";
import {
  addColumnChange,
  type ColumnDraft,
  editColumnChange,
  emptyColumn,
  type TableColumn,
  toColumnDraft,
} from "@/features/structure/structure-form-model.ts";

export type ColumnFormProps = StructureFormContext & {
  table: RelationSummary;
  /** The column to edit; a new one without it. */
  column?: TableColumn;
  support: StructureSupport;
};

function editNote(column: TableColumn, support: StructureSupport): string {
  if (column.generated) {
    return "Only the name of a generated column can change.";
  }
  return support.alter
    ? "Changing the type converts the values that are there."
    : "This database can only rename a column that exists.";
}

export function ColumnForm({
  table,
  column,
  support,
  ...context
}: ColumnFormProps): React.JSX.Element {
  const [draft, setDraft] = useState<ColumnDraft>(() =>
    column ? toColumnDraft(column) : { ...emptyColumn, dataType: "" },
  );
  const change = useMemo(
    () => (column ? editColumnChange(table.id, column, draft) : addColumnChange(table.id, draft)),
    [table.id, column, draft],
  );
  const nameOnly = column !== undefined && (column.generated || !support.alter);

  const update = (next: Partial<ColumnDraft>): void => {
    setDraft((current) => ({ ...current, ...next }));
  };

  return (
    <StructureFormDialog
      {...context}
      title={column ? `Edit ${column.name}` : "Add Column"}
      description={column ? editNote(column, support) : `A new column at the end of ${table.name}.`}
      actionLabel={column ? "Save Column" : "Add Column"}
      change={change}
      hint={column ? "Change something to see the SQL." : "Enter a name and a type to see the SQL."}
    >
      <TextField
        id="column-name"
        label="Name"
        className="[&_input]:font-mono"
        value={draft.name}
        onValueChange={(name) => {
          update({ name });
        }}
      />
      {!nameOnly && (
        <>
          <FormField id="column-type" label="Type">
            <SuggestInput
              id="column-type"
              className="font-mono"
              suggestions={support.types}
              value={draft.dataType}
              onValueChange={(dataType) => {
                update({ dataType });
              }}
            />
          </FormField>
          <TextField
            id="column-default"
            label="Default"
            description="SQL: put text in single quotes, like 'draft'. Empty means no default."
            className="[&_input]:font-mono"
            value={draft.autoIncrement ? "" : draft.default}
            disabled={draft.autoIncrement}
            onValueChange={(next) => {
              update({ default: next });
            }}
          />
          <SwitchField
            label="Nullable"
            description="A row may have no value here (NULL)."
            checked={draft.nullable}
            onCheckedChange={(nullable) => {
              update({ nullable });
            }}
          />
          {!column && support.autoIncrement && (
            <SwitchField
              label="Auto Increment"
              description="The database numbers the rows: 1, 2, 3 and so on."
              checked={draft.autoIncrement}
              onCheckedChange={(autoIncrement) => {
                update({ autoIncrement, nullable: autoIncrement ? false : draft.nullable });
              }}
            />
          )}
          {support.comments && (
            <TextField
              id="column-comment"
              label="Comment"
              value={draft.comment}
              onValueChange={(comment) => {
                update({ comment });
              }}
            />
          )}
        </>
      )}
    </StructureFormDialog>
  );
}
