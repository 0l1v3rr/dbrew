import { useEffect, useMemo, useState } from "react";
import type { DatabaseOptions } from "@/bindings.gen.ts";
import { FormField } from "@/components/form-field.tsx";
import { NameCombobox } from "@/components/name-combobox.tsx";
import { TextField } from "@/components/text-field.tsx";
import { type Connection, connectionName } from "@/features/connections/types.ts";
import { loadDatabaseOptions } from "@/features/structure/api.ts";
import {
  StructureFormDialog,
  type StructureFormContext,
} from "@/features/structure/structure-form-dialog.tsx";
import { createDatabaseChange } from "@/features/structure/structure-form-model.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type CreateDatabaseFormProps = Pick<StructureFormContext, "onRun" | "onClose"> & {
  connection: Connection;
};

function defaultLabel(value: string | undefined): string {
  return value === undefined ? "Default" : `Default (${value})`;
}

export function CreateDatabaseForm({
  connection,
  onRun,
  onClose,
}: CreateDatabaseFormProps): React.JSX.Element {
  const [options, setOptions] = useState<DatabaseOptions | null>(null);
  const [optionsError, setOptionsError] = useState<string>();
  const [name, setName] = useState("");
  const [encoding, setEncoding] = useState<string | null>(null);
  const [collation, setCollation] = useState<string | null>(null);
  const change = useMemo(
    () => createDatabaseChange(name, encoding, collation),
    [name, encoding, collation],
  );

  useEffect(() => {
    let active = true;
    loadDatabaseOptions(connection.id).then(
      (loaded) => {
        if (active) {
          setOptions(loaded);
        }
      },
      (error: unknown) => {
        if (active) {
          setOptionsError(errorMessage(error));
        }
      },
    );
    return () => {
      active = false;
    };
  }, [connection.id]);

  const usedEncoding = encoding ?? options?.defaultEncoding;
  const collations =
    options?.encodings.find((entry) => entry.name === usedEncoding)?.collations ?? [];
  const defaultEncoding = defaultLabel(options?.defaultEncoding);
  // Another encoding can have another default, which only the server knows.
  const defaultCollation = defaultLabel(
    usedEncoding === options?.defaultEncoding ? options?.defaultCollation : undefined,
  );

  return (
    <StructureFormDialog
      connectionId={connection.id}
      production={connection.environment === "production"}
      onRun={onRun}
      onClose={onClose}
      title="Create Database"
      description={`Creates a new, empty database on ${connection.host}. To connect to one that already exists, add a connection instead.`}
      actionLabel="Create Database"
      change={change}
      hint="Name the database to see the SQL."
    >
      <TextField
        id="database-name"
        label="Name"
        className="[&_input]:font-mono"
        value={name}
        onValueChange={setName}
        description={
          options?.showsEveryDatabase
            ? `It shows up in ${connectionName(connection)}, which lists every database of the server.`
            : `DBrew then adds a connection to it below ${connectionName(connection)}, with the same login and settings.`
        }
      />
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <FormField id="database-encoding" label="Encoding" error={optionsError}>
          <NameCombobox
            id="database-encoding"
            label="Encoding"
            empty="No encodings found."
            className="h-9 w-full flex-none"
            names={[defaultEncoding, ...(options?.encodings.map((entry) => entry.name) ?? [])]}
            value={encoding ?? defaultEncoding}
            onValueChange={(next) => {
              setEncoding(next === defaultEncoding ? null : next);
              setCollation(null);
            }}
          />
        </FormField>
        <FormField id="database-collation" label="Collation">
          <NameCombobox
            id="database-collation"
            label="Collation"
            empty="No collations found."
            className="h-9 w-full flex-none"
            names={[defaultCollation, ...collations]}
            value={collation ?? defaultCollation}
            onValueChange={(next) => {
              setCollation(next === defaultCollation ? null : next);
            }}
          />
        </FormField>
      </div>
    </StructureFormDialog>
  );
}
