import { useMemo, useState } from "react";
import { TextField } from "@/components/text-field.tsx";
import type { RelationSummary, StructureSupport } from "@/features/structure/api.ts";
import {
  StructureFormDialog,
  type StructureFormContext,
} from "@/features/structure/structure-form-dialog.tsx";
import { editTableChange } from "@/features/structure/structure-form-model.ts";

export type EditTableFormProps = StructureFormContext & {
  table: RelationSummary;
  support: StructureSupport;
};

export function EditTableForm({
  table,
  support,
  ...context
}: EditTableFormProps): React.JSX.Element {
  const [name, setName] = useState(table.name);
  const [comment, setComment] = useState(table.comment ?? "");
  const change = useMemo(() => editTableChange(table, name, comment), [table, name, comment]);

  return (
    <StructureFormDialog
      {...context}
      title={`Edit ${table.name}`}
      description="Queries and code that use the old name stop working after a rename."
      actionLabel="Save Table"
      change={change}
      hint="Change something to see the SQL."
    >
      <TextField
        id="table-name"
        label="Name"
        className="[&_input]:font-mono"
        value={name}
        onValueChange={setName}
      />
      {support.comments && (
        <TextField id="table-comment" label="Comment" value={comment} onValueChange={setComment} />
      )}
    </StructureFormDialog>
  );
}
