import {
  FunctionSquareIcon,
  ListIcon,
  PlusIcon,
  SearchXIcon,
  Table2Icon,
  ZapIcon,
} from "lucide-react";
import type { SchemaSection } from "@/bindings.gen.ts";
import { SearchInput } from "@/components/search-input.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import type { RelationSummary, SchemaObjects } from "@/features/structure/api.ts";
import { RoutinesSection } from "@/features/structure/routines-section.tsx";
import { SectionEmpty } from "@/features/structure/section-empty.tsx";
import { type Section, SectionTabs } from "@/features/structure/section-tabs.tsx";
import type { StructureTarget } from "@/features/structure/structure-model.ts";
import { TriggersSection } from "@/features/structure/triggers-section.tsx";
import { TypesSection } from "@/features/structure/types-section.tsx";
import { TableError } from "@/features/table/table-error.tsx";

export type SchemaPageProps = {
  schemaId: string;
  section: SchemaSection;
  itemId: string | null;
  relations: readonly RelationSummary[];
  /** Null until they are there. */
  objects: SchemaObjects | null;
  objectsError: string | null;
  search: string;
  canCreate: boolean;
  onSearchChange: (search: string) => void;
  onNavigate: (target: StructureTarget) => void;
  onNewTable: () => void;
  /** The list of the relations that match the search. */
  children: React.ReactNode;
};

const searchLabels: Record<SchemaSection, string> = {
  relations: "Search tables and views",
  functions: "Search functions and source",
  triggers: "Search triggers and source",
  types: "Search types and values",
};

function matches(search: string, texts: readonly (string | null)[]): boolean {
  const needle = search.trim().toLowerCase();
  return texts.some((text) => text !== null && text.toLowerCase().includes(needle));
}

export function SchemaPage({
  schemaId,
  section,
  itemId,
  relations,
  objects,
  objectsError,
  search,
  canCreate,
  onSearchChange,
  onNavigate,
  onNewTable,
  children,
}: SchemaPageProps): React.JSX.Element {
  const routines = objects?.routines ?? null;
  const triggers = objects?.triggers ?? null;
  const enums = objects?.enums ?? null;
  // An engine without functions or types has no use for an empty section of them.
  const sections: Section<SchemaSection>[] = [
    { id: "relations", label: "Tables and Views", count: relations.length },
    ...(routines ? [{ id: "functions" as const, label: "Functions", count: routines.length }] : []),
    { id: "triggers", label: "Triggers", count: triggers?.length ?? null },
    ...(enums ? [{ id: "types" as const, label: "Types", count: enums.length }] : []),
  ];
  const open = sections.some((entry) => entry.id === section) ? section : "relations";

  const select = (id: string): void => {
    onNavigate({ schemaId, tableId: null, itemId: id });
  };
  const openTable = (tableId: string): void => {
    onNavigate({ schemaId: null, tableId });
  };

  const noMatches = (
    <SectionEmpty
      icon={<SearchXIcon />}
      title="No Matches"
      description="Nothing here matches the search."
      action={
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            onSearchChange("");
          }}
        >
          Clear Search
        </Button>
      }
    />
  );

  const content = (): React.ReactNode => {
    switch (open) {
      case "relations":
        if (relations.length === 0) {
          return (
            <SectionEmpty
              icon={<Table2Icon />}
              title="No Tables"
              description="This schema has no tables or views."
            />
          );
        }
        return relations.some((entry) => matches(search, [entry.name, entry.comment]))
          ? children
          : noMatches;
      case "functions": {
        const found = (routines ?? []).filter((entry) =>
          matches(search, [entry.name, entry.source]),
        );
        return routines?.length === 0 ? (
          <SectionEmpty
            icon={<FunctionSquareIcon />}
            title="No Functions"
            description="This schema has no functions or procedures."
          />
        ) : found.length === 0 ? (
          noMatches
        ) : (
          <RoutinesSection routines={found} selectedId={itemId} onSelect={select} />
        );
      }
      case "triggers": {
        const found = (triggers ?? []).filter((entry) =>
          matches(search, [
            entry.name,
            entry.tableName,
            entry.source,
            entry.function?.source ?? null,
          ]),
        );
        return triggers === null ? null : triggers.length === 0 ? (
          <SectionEmpty
            icon={<ZapIcon />}
            title="No Triggers"
            description="Nothing in this schema runs by itself when rows change."
          />
        ) : found.length === 0 ? (
          noMatches
        ) : (
          <TriggersSection
            triggers={found}
            selectedId={itemId}
            onSelect={select}
            onOpenTable={openTable}
            onOpenFunction={(id) => {
              onNavigate({ schemaId: null, tableId: null, section: "functions", itemId: id });
            }}
          />
        );
      }
      case "types": {
        const found = (enums ?? []).filter((entry) =>
          matches(search, [entry.name, ...entry.values]),
        );
        return enums?.length === 0 ? (
          <SectionEmpty
            icon={<ListIcon />}
            title="No Types"
            description="This schema has no enum types of its own."
          />
        ) : found.length === 0 ? (
          noMatches
        ) : (
          <TypesSection enums={found} onOpenTable={openTable} />
        );
      }
    }
  };

  return (
    <>
      <SectionTabs
        label="Schema"
        sections={sections}
        value={open}
        onValueChange={(next) => {
          onSearchChange("");
          onNavigate({ schemaId, tableId: null, section: next, itemId: null });
        }}
      >
        <SearchInput
          value={search}
          onValueChange={onSearchChange}
          placeholder="Search"
          label={searchLabels[open]}
          className="h-7 w-48 @max-2xl:w-28"
        />
        {open === "relations" && (
          <TooltipIconButton
            label="New Table"
            size="xs"
            variant="outline"
            disabled={!canCreate}
            onClick={onNewTable}
          >
            <PlusIcon data-icon="inline-start" />
            <span className="@max-2xl:hidden">New Table</span>
          </TooltipIconButton>
        )}
      </SectionTabs>
      {objectsError !== null && open !== "relations" && (
        <TableError title="Could Not Load the Functions and Triggers" message={objectsError} />
      )}
      {content()}
    </>
  );
}
