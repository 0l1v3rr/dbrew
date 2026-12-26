import {
  KeyRoundIcon,
  LinkIcon,
  PlusIcon,
  ShieldCheckIcon,
  Trash2Icon,
  ZapIcon,
} from "lucide-react";
import { useState } from "react";
import { SearchInput } from "@/components/search-input.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import type { SchemaNode } from "@/features/connections/types.ts";
import type {
  RelationSummary,
  StructureSupport,
  TableStructure,
  Trigger,
} from "@/features/structure/api.ts";
import { ChecksSection } from "@/features/structure/checks-section.tsx";
import { ColumnsSection } from "@/features/structure/columns-section.tsx";
import { ForeignKeysSection } from "@/features/structure/foreign-keys-section.tsx";
import { IndexesSection } from "@/features/structure/indexes-section.tsx";
import { InfoSection } from "@/features/structure/info-section.tsx";
import { SectionEmpty } from "@/features/structure/section-empty.tsx";
import { type Section, SectionTabs } from "@/features/structure/section-tabs.tsx";
import type { StructureForm } from "@/features/structure/structure-form-model.ts";
import type { ChangeRequest } from "@/features/structure/structure-model.ts";
import { TriggersSection } from "@/features/structure/triggers-section.tsx";
import type { RowCounts } from "@/features/table/use-row-counts.ts";

export type TableSection =
  "columns" | "indexes" | "foreignKeys" | "checks" | "triggers" | "permissions" | "information";

export type TablePageProps = {
  relation: RelationSummary;
  table: TableStructure;
  section: TableSection;
  /** The columns in the schema tree, for the icon of their type. */
  nodes: readonly SchemaNode[];
  /** The names of the relations of the schema, by id. */
  names: ReadonlyMap<string, string>;
  /** Null until they are there. */
  triggers: readonly Trigger[] | null;
  support: StructureSupport;
  counts: RowCounts;
  /** What the open Permissions section shows; null where the engine has no users. */
  permissions: React.ReactNode;
  permissionSearch: string;
  selected: ReadonlySet<string>;
  onSectionChange: (section: TableSection) => void;
  onSelectedChange: (selected: Set<string>) => void;
  onEdit: (form: StructureForm) => void;
  onDrop: (request: ChangeRequest) => void;
  onOpenTable: (tableId: string) => void;
  onOpenFunction: (functionId: string) => void;
  onPermissionSearchChange: (search: string) => void;
};

export function TablePage({
  relation,
  table,
  section,
  nodes,
  names,
  triggers,
  support,
  counts,
  permissions,
  permissionSearch,
  selected,
  onSectionChange,
  onSelectedChange,
  onEdit,
  onDrop,
  onOpenTable,
  onOpenFunction,
  onPermissionSearchChange,
}: TablePageProps): React.JSX.Element {
  const [triggerId, setTriggerId] = useState<string | null>(null);
  const { canAlter } = relation;
  const isTable = relation.kind === "table";
  const chosen = table.columns.filter((column) => selected.has(column.name));
  const dropLabel = chosen.length > 1 ? `Drop ${String(chosen.length)} Columns` : "Drop Column";
  const sections: Section<TableSection>[] = [
    { id: "columns", label: "Columns", count: table.columns.length },
    ...(isTable || table.indexes.length > 0
      ? [{ id: "indexes" as const, label: "Indexes", count: table.indexes.length }]
      : []),
    ...(isTable
      ? [
          { id: "foreignKeys" as const, label: "Foreign Keys", count: table.foreignKeys.length },
          { id: "checks" as const, label: "Checks", count: table.checks.length },
        ]
      : []),
    { id: "triggers", label: "Triggers", count: triggers?.length ?? null },
    ...(permissions === null
      ? []
      : [{ id: "permissions" as const, label: "Permissions", count: null }]),
    { id: "information", label: "Information", count: null },
  ];

  const addButton = (label: string, form: StructureForm): React.JSX.Element => (
    <TooltipIconButton
      label={label}
      size="xs"
      variant="outline"
      disabled={!canAlter}
      onClick={() => {
        onEdit(form);
      }}
    >
      <PlusIcon data-icon="inline-start" />
      <span className="@max-2xl:hidden">{label}</span>
    </TooltipIconButton>
  );

  const add = (): React.ReactNode => {
    if (!isTable) {
      return null;
    }
    switch (section) {
      case "columns":
        return addButton("Add Column", { kind: "addColumn", table: relation });
      case "indexes":
        return addButton("Add Index", { kind: "addIndex", table: relation, structure: table });
      case "foreignKeys":
        return (
          support.alter &&
          addButton("Add Foreign Key", { kind: "addForeignKey", table: relation, structure: table })
        );
      case "checks":
        return support.alter && addButton("Add Check", { kind: "addCheck", table: relation });
      case "triggers":
      case "permissions":
      case "information":
        return null;
    }
  };

  const content = (): React.ReactNode => {
    switch (section) {
      case "columns":
        return (
          <ColumnsSection
            columns={table.columns}
            nodes={nodes}
            canAlter={canAlter}
            selected={selected}
            onSelectedChange={onSelectedChange}
            onEdit={(column) => {
              onEdit({ kind: "editColumn", table: relation, column });
            }}
            onDrop={(columns) => {
              onDrop({ kind: "dropColumns", table: relation, columns });
            }}
          />
        );
      case "indexes":
        return table.indexes.length === 0 ? (
          <SectionEmpty
            icon={<KeyRoundIcon />}
            title="No Indexes"
            description="An index finds rows by its columns faster."
          />
        ) : (
          <IndexesSection
            indexes={table.indexes}
            canAlter={canAlter}
            onDrop={(index) => {
              onDrop({ kind: "dropIndex", table: relation, index });
            }}
          />
        );
      case "foreignKeys":
        return table.foreignKeys.length === 0 ? (
          <SectionEmpty
            icon={<LinkIcon />}
            title="No Foreign Keys"
            description="This table does not point to another one."
          />
        ) : (
          <ForeignKeysSection
            foreignKeys={table.foreignKeys}
            names={names}
            canDrop={canAlter && support.alter}
            onDrop={(name) => {
              onDrop({ kind: "dropForeignKey", table: relation, name });
            }}
            onOpenTable={onOpenTable}
          />
        );
      case "checks":
        return table.checks.length === 0 ? (
          <SectionEmpty
            icon={<ShieldCheckIcon />}
            title="No Checks"
            description="A check is a condition every row must meet, like price >= 0."
          />
        ) : (
          <ChecksSection
            checks={table.checks}
            canAlter={canAlter}
            onDrop={(name) => {
              onDrop({ kind: "dropCheck", table: relation, name });
            }}
          />
        );
      case "triggers":
        return triggers === null ? null : triggers.length === 0 ? (
          <SectionEmpty
            icon={<ZapIcon />}
            title="No Triggers"
            description="Nothing runs by itself when rows here change."
          />
        ) : (
          <TriggersSection
            triggers={triggers}
            selectedId={triggerId}
            onSelect={setTriggerId}
            onOpenTable={onOpenTable}
            onOpenFunction={onOpenFunction}
          />
        );
      case "permissions":
        return permissions;
      case "information":
        return <InfoSection relation={relation} counts={counts} />;
    }
  };

  return (
    <>
      <SectionTabs
        label={relation.name}
        sections={sections}
        value={section}
        onValueChange={onSectionChange}
      >
        {section === "columns" && isTable && (
          <TooltipIconButton
            label={dropLabel}
            description={
              chosen.length > 1
                ? "Deletes the columns and everything in them."
                : "Deletes the column and everything in it."
            }
            size="xs"
            className="hover:text-destructive"
            disabled={!canAlter || chosen.length === 0}
            onClick={() => {
              onDrop({
                kind: "dropColumns",
                table: relation,
                columns: chosen.map((column) => column.name),
              });
            }}
          >
            <Trash2Icon data-icon="inline-start" />
            <span className="@max-2xl:hidden">{dropLabel}</span>
          </TooltipIconButton>
        )}
        {add()}
        {section === "permissions" && (
          <SearchInput
            value={permissionSearch}
            onValueChange={onPermissionSearchChange}
            placeholder="Search"
            label="Search users"
            className="h-7 w-48 @max-2xl:w-28"
          />
        )}
      </SectionTabs>
      {content()}
    </>
  );
}
