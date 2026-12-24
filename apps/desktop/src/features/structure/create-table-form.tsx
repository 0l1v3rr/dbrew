import { PlusIcon, XIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { SuggestInput } from "@/components/suggest-input.tsx";
import { TextField } from "@/components/text-field.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Input } from "@/components/ui/input.tsx";
import type { StructureSupport } from "@/features/structure/api.ts";
import {
  StructureFormDialog,
  type StructureFormContext,
} from "@/features/structure/structure-form-dialog.tsx";
import {
  createTableChange,
  emptyColumn,
  firstColumn,
  type NewColumnDraft,
} from "@/features/structure/structure-form-model.ts";
import { cn } from "@/lib/utils.ts";

export type CreateTableFormProps = StructureFormContext & {
  schemaId: string;
  schemaName: string;
  support: StructureSupport;
};

const cell = "h-8 font-mono text-xs md:text-xs";

export function CreateTableForm({
  schemaId,
  schemaName,
  support,
  ...context
}: CreateTableFormProps): React.JSX.Element {
  const [name, setName] = useState("");
  const [comment, setComment] = useState("");
  const [columns, setColumns] = useState(() => [firstColumn(support)]);
  const [nextId, setNextId] = useState(1);
  const change = useMemo(
    () => createTableChange(schemaId, name, comment, columns),
    [schemaId, name, comment, columns],
  );

  const update = (id: number, next: Partial<NewColumnDraft>): void => {
    setColumns((current) =>
      current.map((column) => (column.id === id ? { ...column, ...next } : column)),
    );
  };

  return (
    <StructureFormDialog
      {...context}
      title="New Table"
      description={`A new table in ${schemaName}.`}
      actionLabel="Create Table"
      change={change}
      hint="Name the table, and give every column a name and a type, to see the SQL."
      className="sm:max-w-3xl"
    >
      <div className={cn("grid gap-4", support.comments && "sm:grid-cols-2")}>
        <TextField
          id="table-name"
          label="Name"
          className="[&_input]:font-mono"
          value={name}
          onValueChange={setName}
        />
        {support.comments && (
          <TextField
            id="table-comment"
            label="Comment"
            value={comment}
            onValueChange={setComment}
          />
        )}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Columns</h3>
        <div
          role="group"
          aria-label="Columns"
          className={cn(
            "grid items-center gap-x-2 gap-y-1.5 overflow-x-auto p-0.5 text-xs text-muted-foreground",
            support.autoIncrement
              ? "grid-cols-[minmax(7rem,1fr)_minmax(7rem,1fr)_minmax(6rem,1fr)_repeat(3,max-content)_2rem]"
              : "grid-cols-[minmax(7rem,1fr)_minmax(7rem,1fr)_minmax(6rem,1fr)_repeat(2,max-content)_2rem]",
          )}
        >
          <span>Name</span>
          <span>Type</span>
          <span>Default</span>
          <span>Key</span>
          <span>Nullable</span>
          {support.autoIncrement && <span>Auto</span>}
          <span />
          {columns.map((column, index) => {
            const label = column.name.trim() || `column ${String(index + 1)}`;
            return (
              <div key={column.id} className="contents text-foreground">
                <Input
                  aria-label={`Name of column ${String(index + 1)}`}
                  autoComplete="off"
                  spellCheck={false}
                  className={cell}
                  value={column.name}
                  onChange={(event) => {
                    update(column.id, { name: event.target.value });
                  }}
                />
                <SuggestInput
                  aria-label={`Type of ${label}`}
                  className={cell}
                  suggestions={support.types}
                  value={column.dataType}
                  onValueChange={(dataType) => {
                    update(column.id, { dataType });
                  }}
                />
                <Input
                  aria-label={`Default of ${label}`}
                  autoComplete="off"
                  spellCheck={false}
                  className={cell}
                  disabled={column.autoIncrement}
                  value={column.autoIncrement ? "" : column.default}
                  onChange={(event) => {
                    update(column.id, { default: event.target.value });
                  }}
                />
                <Checkbox
                  aria-label={`${label} is in the primary key`}
                  className="mx-auto"
                  checked={column.key}
                  onCheckedChange={(key) => {
                    update(column.id, { key });
                  }}
                />
                <Checkbox
                  aria-label={`${label} takes NULL`}
                  className="mx-auto"
                  checked={column.nullable && !column.key}
                  disabled={column.key}
                  onCheckedChange={(nullable) => {
                    update(column.id, { nullable });
                  }}
                />
                {support.autoIncrement && (
                  <Checkbox
                    aria-label={`The database numbers ${label}`}
                    className="mx-auto"
                    checked={column.autoIncrement}
                    onCheckedChange={(autoIncrement) => {
                      update(column.id, {
                        autoIncrement,
                        nullable: autoIncrement ? false : column.nullable,
                      });
                    }}
                  />
                )}
                <TooltipIconButton
                  type="button"
                  label={`Remove ${label}`}
                  className="text-muted-foreground hover:text-destructive"
                  disabled={columns.length === 1}
                  onClick={() => {
                    setColumns((current) => current.filter((entry) => entry.id !== column.id));
                  }}
                >
                  <XIcon />
                </TooltipIconButton>
              </div>
            );
          })}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="self-start"
          onClick={() => {
            setColumns((current) => [...current, { ...emptyColumn, id: nextId, key: false }]);
            setNextId((current) => current + 1);
          }}
        >
          <PlusIcon data-icon="inline-start" />
          Add Column
        </Button>
        <p className="text-xs text-muted-foreground">
          A default is SQL: put text in single quotes, like &apos;draft&apos;.
          {!support.alter &&
            " This database cannot change the primary key of a table later, only add, rename and drop columns."}
        </p>
      </div>
    </StructureFormDialog>
  );
}
