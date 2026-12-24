import {
  ArrowLeftIcon,
  DatabaseIcon,
  EyeIcon,
  FileCodeIcon,
  FolderIcon,
  PencilIcon,
  PlusIcon,
  SearchXIcon,
  Table2Icon,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { StructureChange } from "@/bindings.gen.ts";
import { OptionSelect } from "@/components/option-select.tsx";
import { ProductionBadge } from "@/components/production-badge.tsx";
import { SearchInput } from "@/components/search-input.tsx";
import { StatusBar } from "@/components/status-bar.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { NotConnected } from "@/features/connections/not-connected.tsx";
import { schemaIcons } from "@/features/connections/schema-icons.ts";
import { type Connection, connectionName } from "@/features/connections/types.ts";
import { runQuery } from "@/features/query/api.ts";
import { loadSchemaStructure, type RelationSummary } from "@/features/structure/api.ts";
import { RelationList } from "@/features/structure/relation-list.tsx";
import { RelationMenuItems } from "@/features/structure/relation-menu-items.tsx";
import { StructureChangeDialog } from "@/features/structure/structure-change-dialog.tsx";
import {
  describeForm,
  openedAfter,
  type StructureForm,
} from "@/features/structure/structure-form-model.ts";
import { StructureForms } from "@/features/structure/structure-forms.tsx";
import {
  type ChangeRequest,
  describeChange,
  formatBytes,
  listRelations,
  nextSort,
  propertyLabels,
  type RelationSort,
  type StructureLocation,
  totalBytes,
} from "@/features/structure/structure-model.ts";
import { StructureToolbar } from "@/features/structure/structure-toolbar.tsx";
import { TableDetail } from "@/features/structure/table-detail.tsx";
import { useStructureData } from "@/features/structure/use-structure-data.ts";
import { TableError } from "@/features/table/table-error.tsx";
import { useRowCounts } from "@/features/table/use-row-counts.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type StructureViewProps = {
  connection: Connection;
  location: StructureLocation;
  onNavigate: (location: StructureLocation) => void;
  onOpenTable: (table: { id: string; label: string }) => void;
  onNewQuery: (tableId: string) => void;
  onConnect: () => void;
  onRefreshConnection: () => void;
};

const noRelations: readonly RelationSummary[] = [];
const nothingSelected: ReadonlySet<string> = new Set();

function count(value: number, one: string, many: string): string {
  return `${value.toLocaleString("en-US")} ${value === 1 ? one : many}`;
}

const divider = (
  <Separator orientation="vertical" className="mx-1 data-vertical:h-4 data-vertical:self-center" />
);

export function StructureView({
  connection,
  location,
  onNavigate,
  onOpenTable,
  onNewQuery,
  onConnect,
  onRefreshConnection,
}: StructureViewProps): React.JSX.Element {
  const { status, schema } = connection;
  const schemas = schema.filter((node) => node.kind === "schema");
  const current = schemas.find((node) => node.id === location.schemaId) ?? schemas[0];
  const schemaId = current?.id ?? null;
  const tableId = current ? location.tableId : null;
  const [reloads, setReloads] = useState(0);
  const { structure, table, error, loading } = useStructureData(
    connection.id,
    schema,
    { schemaId, tableId },
    reloads,
    status === "connected",
  );
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<RelationSort>({ key: "name", descending: false });
  const [selected, setSelected] = useState(nothingSelected);
  const [selectedColumns, setSelectedColumns] = useState(nothingSelected);
  const [request, setRequest] = useState<ChangeRequest | null>(null);
  const [form, setForm] = useState<StructureForm | null>(null);
  const [running, setRunning] = useState(false);
  const counts = useRowCounts(connection.id);

  const relations = structure?.relations ?? noRelations;
  const listed = useMemo(() => listRelations(relations, search, sort), [relations, search, sort]);
  const labels = useMemo(() => propertyLabels(relations), [relations]);
  const names = useMemo(
    () => new Map(relations.map((relation) => [relation.id, relation.name])),
    [relations],
  );
  const opened = tableId === null ? undefined : relations.find((entry) => entry.id === tableId);
  const targets = opened ? [opened] : listed.filter((relation) => selected.has(relation.id));

  const navigate = (next: StructureLocation): void => {
    setSelectedColumns(nothingSelected);
    onNavigate(next);
  };

  const changed = (done: string): void => {
    toast.add({ title: done, type: "success" });
    setSelected(nothingSelected);
    setSelectedColumns(nothingSelected);
    counts.clear();
    setReloads((value) => value + 1);
    onRefreshConnection();
  };

  const runForm = async (change: StructureChange, sql: string): Promise<void> => {
    await runQuery(connection.id, crypto.randomUUID(), sql);
    // The id of a new or renamed table is for the driver to say.
    const name = openedAfter(change, tableId);
    if (name !== null && schemaId !== null) {
      const next = await loadSchemaStructure(connection.id, schemaId).catch(() => null);
      const table = next?.relations.find((relation) => relation.name === name);
      onNavigate({ schemaId, tableId: table?.id ?? null });
    }
    // The refresh takes the tab away for a moment, and a form that is still there starts anew.
    setForm(null);
    changed(describeForm(change));
  };

  const run = (change: ChangeRequest, sql: string): void => {
    setRequest(null);
    setRunning(true);
    runQuery(connection.id, crypto.randomUUID(), sql)
      .then(
        () => {
          if (change.kind === "drop" && change.relations.some((entry) => entry.id === tableId)) {
            onNavigate({ schemaId, tableId: null });
          }
          changed(describeChange(change).done);
        },
        (failure: unknown) => {
          toast.add({
            title: "Could not run the change",
            description: errorMessage(failure),
            type: "error",
          });
        },
      )
      .finally(() => {
        setRunning(false);
      });
  };

  if (status !== "connected") {
    return status === "connecting" ? (
      <div className="flex h-full items-center justify-center">
        <Spinner aria-label="Connecting" />
      </div>
    ) : (
      <NotConnected
        message={
          connection.error ?? `Connect to ${connectionName(connection)} to see its structure.`
        }
        onConnect={onConnect}
      />
    );
  }

  if (!current) {
    return (
      <Empty className="h-full">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <DatabaseIcon />
          </EmptyMedia>
          <EmptyTitle>No Schemas</EmptyTitle>
          <EmptyDescription>This connection shows no schema to look at.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const Icon = opened ? schemaIcons[opened.kind] : null;
  const size = relations.reduce((sum, relation) => sum + (totalBytes(relation) ?? 0), 0);
  const tables = relations.filter((relation) => relation.kind === "table").length;

  return (
    <div className="flex h-full flex-col">
      <StructureToolbar
        targets={targets}
        readOnly={relations.length > 0 && relations.every((relation) => !relation.canDrop)}
        loading={loading || running}
        onTruncate={() => {
          setRequest({ kind: "truncate", relations: targets });
        }}
        onDrop={() => {
          setRequest({ kind: "drop", relations: targets });
        }}
        onReload={() => {
          counts.clear();
          setReloads((value) => value + 1);
        }}
      >
        {tableId === null ? (
          <>
            <SearchInput
              value={search}
              onValueChange={setSearch}
              placeholder="Search tables and views"
              label="Search structure"
              className="h-7 w-60 shrink"
            />
            {schemas.length > 1 && (
              <>
                {divider}
                <OptionSelect
                  label="Schema"
                  icon={<FolderIcon className="text-muted-foreground" />}
                  className="min-w-0 gap-1 border-transparent px-1.5 text-xs shadow-none data-[size=sm]:h-6 dark:bg-transparent"
                  options={schemas.map((node) => ({ label: node.label, value: node.id }))}
                  value={current.id}
                  onValueChange={(next) => {
                    setSelected(nothingSelected);
                    navigate({ schemaId: next, tableId: null });
                  }}
                />
              </>
            )}
            {divider}
            <TooltipIconButton
              label="New Table"
              size="xs"
              disabled={!structure?.canCreate}
              onClick={() => {
                setForm({ kind: "createTable", schemaId: current.id });
              }}
            >
              <PlusIcon data-icon="inline-start" />
              <span className="@max-2xl:hidden">New Table</span>
            </TooltipIconButton>
          </>
        ) : (
          <>
            <Button
              size="xs"
              variant="ghost"
              className="text-muted-foreground"
              onClick={() => {
                navigate({ schemaId, tableId: null });
              }}
            >
              <ArrowLeftIcon data-icon="inline-start" />
              {current.label}
            </Button>
            <span className="text-muted-foreground">/</span>
            {opened && Icon && (
              <span className="flex min-w-0 items-center gap-1.5 px-1 text-[13px] font-medium">
                <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{opened.name}</span>
                {opened.detail !== null && (
                  <span className="text-xs font-normal text-muted-foreground">{opened.detail}</span>
                )}
              </span>
            )}
            {opened && (
              <>
                {divider}
                {opened.kind === "table" && (
                  <TooltipIconButton
                    label="Edit Table"
                    size="xs"
                    disabled={!opened.canAlter}
                    onClick={() => {
                      setForm({ kind: "editTable", table: opened });
                    }}
                  >
                    <PencilIcon data-icon="inline-start" />
                    <span className="@max-3xl:hidden">Edit</span>
                  </TooltipIconButton>
                )}
                <TooltipIconButton
                  label="Open Data"
                  size="xs"
                  onClick={() => {
                    onOpenTable({ id: opened.id, label: opened.name });
                  }}
                >
                  <EyeIcon data-icon="inline-start" />
                  <span className="@max-3xl:hidden">Open</span>
                </TooltipIconButton>
                <TooltipIconButton
                  label="New Query"
                  size="xs"
                  onClick={() => {
                    onNewQuery(opened.id);
                  }}
                >
                  <FileCodeIcon data-icon="inline-start" />
                  <span className="@max-3xl:hidden">New Query</span>
                </TooltipIconButton>
              </>
            )}
          </>
        )}
      </StructureToolbar>
      {error !== null && <TableError title="Could Not Load the Structure" message={error} />}
      {structure && opened && table ? (
        <TableDetail
          relation={opened}
          table={table}
          names={names}
          selected={selectedColumns}
          onSelectedChange={setSelectedColumns}
          support={structure.support}
          counts={counts}
          onEdit={setForm}
          onDrop={setRequest}
          onOpenReference={(id) => {
            navigate({ schemaId, tableId: id });
          }}
        />
      ) : tableId !== null || structure === null ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          {loading && <Spinner aria-label="Loading structure" />}
        </div>
      ) : listed.length === 0 ? (
        <Empty className="min-h-0 flex-1">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              {relations.length === 0 ? <Table2Icon /> : <SearchXIcon />}
            </EmptyMedia>
            <EmptyTitle>{relations.length === 0 ? "No Tables" : "No Matches"}</EmptyTitle>
            <EmptyDescription>
              {relations.length === 0
                ? "This schema has no tables or views."
                : "No table or view matches the search."}
            </EmptyDescription>
          </EmptyHeader>
          {relations.length > 0 && (
            <EmptyContent>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch("");
                }}
              >
                Clear Search
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <RelationList
          relations={listed}
          propertyLabels={labels}
          counts={counts}
          sort={sort}
          selected={selected}
          onSort={(key) => {
            setSort((value) => nextSort(value, key));
          }}
          onSelectedChange={setSelected}
          onOpen={(relation) => {
            navigate({ schemaId, tableId: relation.id });
          }}
          menu={(relation) => (
            <RelationMenuItems
              relation={relation}
              onOpenStructure={(entry) => {
                navigate({ schemaId, tableId: entry.id });
              }}
              onOpenData={(entry) => {
                onOpenTable({ id: entry.id, label: entry.name });
              }}
              onNewQuery={(entry) => {
                onNewQuery(entry.id);
              }}
              onCount={(entry) => {
                counts.start(entry.id);
              }}
              onEdit={(entry) => {
                setForm({ kind: "editTable", table: entry });
              }}
              onTruncate={(entry) => {
                setRequest({ kind: "truncate", relations: [entry] });
              }}
              onDrop={(entry) => {
                setRequest({ kind: "drop", relations: [entry] });
              }}
            />
          )}
        />
      )}
      <StatusBar>
        {connection.environment === "production" && <ProductionBadge />}
        {tableId === null &&
          structure?.properties.map((property) => (
            <span key={property.label} className="min-w-0 truncate">
              {property.label} <span className="text-foreground">{property.value}</span>
            </span>
          ))}
        <span className="ml-auto flex shrink-0 items-center gap-4">
          {opened && table ? (
            <>
              <span>{count(table.columns.length, "column", "columns")}</span>
              <span>{count(table.indexes.length, "index", "indexes")}</span>
              <span>{count(table.foreignKeys.length, "foreign key", "foreign keys")}</span>
            </>
          ) : (
            <>
              {tableId === null && targets.length > 0 && (
                <span>{targets.length.toLocaleString("en-US")} selected</span>
              )}
              <span>{count(tables, "table", "tables")}</span>
              {relations.length > tables && (
                <span>{count(relations.length - tables, "view", "views")}</span>
              )}
              {size > 0 && <span>{formatBytes(size)}</span>}
            </>
          )}
        </span>
      </StatusBar>
      <StructureChangeDialog
        connectionId={connection.id}
        connectionName={connectionName(connection)}
        production={connection.environment === "production"}
        request={request}
        support={structure?.support}
        onConfirm={run}
        onClose={() => {
          setRequest(null);
        }}
      />
      {form && structure && (
        <StructureForms
          form={form}
          schema={schema}
          support={structure.support}
          connectionId={connection.id}
          production={connection.environment === "production"}
          onRun={runForm}
          onClose={() => {
            setForm(null);
          }}
        />
      )}
    </div>
  );
}
