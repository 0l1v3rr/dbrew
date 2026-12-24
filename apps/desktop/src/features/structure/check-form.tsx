import { useMemo, useState } from "react";
import { TextField } from "@/components/text-field.tsx";
import type { RelationSummary } from "@/features/structure/api.ts";
import {
  StructureFormDialog,
  type StructureFormContext,
} from "@/features/structure/structure-form-dialog.tsx";
import { addCheckChange } from "@/features/structure/structure-form-model.ts";

export type CheckFormProps = StructureFormContext & {
  table: RelationSummary;
};

export function CheckForm({ table, ...context }: CheckFormProps): React.JSX.Element {
  const [condition, setCondition] = useState("");
  const [name, setName] = useState("");
  const change = useMemo(
    () => addCheckChange(table.id, name, condition),
    [table.id, name, condition],
  );

  return (
    <StructureFormDialog
      {...context}
      title="Add Check"
      description={`A condition every row of ${table.name} must meet. It is refused when a row that is there does not.`}
      actionLabel="Add Check"
      change={change}
      hint="Enter a condition to see the SQL."
    >
      <TextField
        id="check-condition"
        label="Condition"
        description="SQL, as after WHERE: price >= 0, or status IN ('draft', 'paid')."
        className="[&_input]:font-mono"
        value={condition}
        onValueChange={setCondition}
      />
      <TextField
        id="check-name"
        label="Name"
        description="Shown in the error when a row breaks it. Empty lets the database pick one."
        className="[&_input]:font-mono"
        value={name}
        onValueChange={setName}
      />
    </StructureFormDialog>
  );
}
