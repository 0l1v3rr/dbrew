import { TableIcon } from "lucide-react";
import { describe, expect, it } from "vitest";
import type { ForeignKeyStructure } from "@/bindings.gen.ts";
import type { SchemaNode } from "@/features/connections/types.ts";
import { referencedRow } from "@/features/table/referenced-row.ts";

function table(id: string, label: string, columns: [ident: string, label: string][]): SchemaNode {
  return {
    id,
    label,
    kind: "table",
    icon: TableIcon,
    children: columns.map(([ident, name]) => ({
      id: `${id}.${ident}`,
      label: name,
      kind: "column",
      icon: TableIcon,
    })),
  };
}

const people = table('public."My People"', "My People", [
  ["tenant", "tenant"],
  ['"the id"', "the id"],
]);
const schema: SchemaNode[] = [
  { id: "public", label: "public", kind: "schema", icon: TableIcon, children: [people] },
];

function key(columns: string[], referencedColumns: string[], references = people.id) {
  return {
    name: null,
    columns,
    references,
    referencedColumns,
    onUpdate: "NO ACTION",
    onDelete: "NO ACTION",
  } satisfies ForeignKeyStructure;
}

describe("referencedRow", () => {
  it("finds the row with the quoted names of the other table", () => {
    const found = referencedRow([key(["owner"], ["the id"])], "owner", { owner: "O'1" }, schema);

    expect(found).toEqual({ table: people, filter: `"the id" = 'O''1'` });
  });

  it("uses every column of a key", () => {
    const keys = [key(["tenant_id", "owner"], ["tenant", "the id"])];

    const found = referencedRow(keys, "owner", { tenant_id: "3", owner: "7" }, schema);

    expect(found).toEqual({ table: people, filter: `tenant = '3' AND "the id" = '7'` });
  });

  it.each([
    ["a hidden column", { owner: "7" }, people.id, /Show tenant_id first/],
    ["a part that is NULL", { owner: "7", tenant_id: null }, people.id, /is NULL/],
    ["a table out of reach", { owner: "7", tenant_id: "3" }, "other.t", /not in the schema/],
  ])("says why it cannot for %s", (_name, values, references, problem) => {
    const keys = [key(["tenant_id", "owner"], ["tenant", "the id"], references)];

    const found = referencedRow(keys, "owner", values, schema);

    expect("problem" in found && found.problem).toMatch(problem);
  });
});
