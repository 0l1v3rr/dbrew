import { CheckForm } from "@/features/structure/check-form.tsx";
import { ColumnForm } from "@/features/structure/column-form.tsx";
import { CreateTableForm } from "@/features/structure/create-table-form.tsx";
import { EditTableForm } from "@/features/structure/edit-table-form.tsx";
import { ForeignKeyForm } from "@/features/structure/foreign-key-form.tsx";
import { IndexForm } from "@/features/structure/index-form.tsx";
import type { SchemaNode } from "@/features/connections/types.ts";
import type { StructureSupport } from "@/features/structure/api.ts";
import type { StructureFormContext } from "@/features/structure/structure-form-dialog.tsx";
import type { StructureForm } from "@/features/structure/structure-form-model.ts";

export type StructureFormsProps = StructureFormContext & {
  form: StructureForm;
  schema: readonly SchemaNode[];
  support: StructureSupport;
};

export function StructureForms({
  form,
  schema,
  support,
  ...context
}: StructureFormsProps): React.JSX.Element {
  switch (form.kind) {
    case "createTable":
      return (
        <CreateTableForm
          {...context}
          schemaId={form.schemaId}
          schemaName={schema.find((node) => node.id === form.schemaId)?.label ?? ""}
          support={support}
        />
      );
    case "editTable":
      return <EditTableForm {...context} table={form.table} support={support} />;
    case "addColumn":
      return <ColumnForm {...context} table={form.table} support={support} />;
    case "editColumn":
      return <ColumnForm {...context} table={form.table} column={form.column} support={support} />;
    case "addIndex":
      return (
        <IndexForm {...context} table={form.table} structure={form.structure} support={support} />
      );
    case "addCheck":
      return <CheckForm {...context} table={form.table} />;
    case "addForeignKey":
      return (
        <ForeignKeyForm
          {...context}
          table={form.table}
          structure={form.structure}
          schema={schema}
        />
      );
  }
}
