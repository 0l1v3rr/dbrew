import {
  ArrowLeftIcon,
  DatabaseIcon,
  EyeIcon,
  FileCodeIcon,
  FolderIcon,
  PencilIcon,
} from "lucide-react";
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import type { StructureChange } from "@/bindings.gen.ts";
import { OptionSelect } from "@/components/option-select.tsx";
import { ProductionBadge } from "@/components/production-badge.tsx";
import { StatusBar } from "@/components/status-bar.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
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
import { type Connection, connectionName, type SchemaNode } from "@/features/connections/types.ts";
import { useEngines } from "@/features/engines/use-engines.ts";
import { runQuery } from "@/features/query/api.ts";
import { loadSchemaStructure, type RelationSummary } from "@/features/structure/api.ts";
import { RelationList } from "@/features/structure/relation-list.tsx";
import { RowCount } from "@/features/structure/row-count.tsx";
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
  findNode,
  formatBytes,
  listRelations,
  nextSort,
  propertyLabels,
  type RelationSort,
  schemaOf,
  type StructureLocation,
  type StructureTarget,
  totalBytes,
} from "@/features/structure/structure-model.ts";
import { StructureToolbar } from "@/features/structure/structure-toolbar.tsx";
import { SchemaPage } from "@/features/structure/schema-page.tsx";
import { TablePage, type TableSection } from "@/features/structure/table-page.tsx";
import { useSchemaObjects } from "@/features/structure/use-schema-objects.ts";
import { useStructureData } from "@/features/structure/use-structure-data.ts";
import { TableError } from "@/features/table/table-error.tsx";
import { useRowCounts } from "@/features/table/use-row-counts.ts";
import { type Edits, noEdits } from "@/features/users/access-model.ts";
import { loadTableAccess } from "@/features/users/api.ts";
import { PermissionsPanel } from "@/features/users/permissions-panel.tsx";
import { useEdits } from "@/features/users/use-edits.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type StructureViewProps = {
  connection: Connection;
  location: StructureLocation;
  onNavigate: (target: StructureTarget) => void;
  onOpenTable: (table: { id: string; label: string }) => void;
  onNewQuery: (tableId: string) => void;
  onConnect: () => void;
  onRefreshConnection: () => void;
  onPendingCountChange: (count: number) => void;
};

const noRelations: readonly RelationSummary[] = [];
const noNodes: readonly SchemaNode[] = [];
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
  onPendingCountChange,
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
  const { objects, error: objectsError } = useSchemaObjects(
    connection.id,
    schema,
    schemaId,
    reloads,
    status === "connected",
  );
  const [tableSection, setTableSection] = useState<{
    tableId: string | null;
    section: TableSection;
  }>({ tableId: null, section: "columns" });
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<RelationSort>({ key: "name", descending: false });
  const [selected, setSelected] = useState(nothingSelected);
  const [selectedColumns, setSelectedColumns] = useState(nothingSelected);
  const [request, setRequest] = useState<ChangeRequest | null>(null);
  const [form, setForm] = useState<StructureForm | null>(null);
  const [running, setRunning] = useState(false);
  const counts = useRowCounts(connection.id);
  const edits = useEdits();
  const [permissionSearch, setPermissionSearch] = useState("");
  const managesUsers = useEngines().some(
    (engine) => engine.id === connection.engine && engine.managesUsers,
  );
  const reportPendingCount = useEffectEvent(onPendingCountChange);

  useEffect(() => {
    reportPendingCount(edits.count);
  }, [edits.count]);

  const { change: changeEdits } = edits;
  const editPermissions = useCallback(
    (update: (current: Edits) => Edits) => {
      if (tableId !== null) {
        changeEdits(tableId, update);
      }
    },
    [changeEdits, tableId],
  );

  const relations = structure?.relations ?? noRelations;
  const listed = useMemo(() => listRelations(relations, search, sort), [relations, search, sort]);
  const labels = useMemo(() => propertyLabels(relations), [relations]);
  const names = useMemo(
    () => new Map(relations.map((relation) => [relation.id, relation.name])),
    [relations],
  );
  const opened = tableId === null ? undefined : relations.find((entry) => entry.id === tableId);
  const targets = opened ? [opened] : listed.filter((relation) => selected.has(relation.id));

  const triggers = useMemo(
    () => objects?.triggers.filter((trigger) => trigger.table === tableId) ?? null,
    [objects, tableId],
  );

  const forgetPermissions = (tables: readonly string[]): void => {
    for (const table of tables) {
      changeEdits(table, () => noEdits);
    }
  };

  const navigate = (next: StructureTarget): void => {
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
    if (change.kind === "editTable") {
      forgetPermissions([change.table]);
    }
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
          if (change.kind === "drop") {
            forgetPermissions(change.relations.map((entry) => entry.id));
          }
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
  const openedSize = opened ? totalBytes(opened) : null;
  const tables = relations.filter((relation) => relation.kind === "table").length;
  const inRelations = tableId === null && location.section === "relations";

  // A table or function can be in another schema than the one that is open.
  const goTo = (target: StructureTarget): void => {
    const id = target.tableId ?? target.itemId ?? null;
    const home = target.schemaId ?? (id === null ? null : (schemaOf(schema, id)?.id ?? null));
    navigate({ ...target, schemaId: home ?? schemaId });
  };
  const openTable = (id: string): void => {
    goTo({ schemaId: null, tableId: id });
  };
  const openFunction = (id: string): void => {
    goTo({ schemaId: null, tableId: null, section: "functions", itemId: id });
  };

  return (
    <div className="flex h-full flex-col">
      <StructureToolbar
        targets={targets}
        readOnly={relations.length > 0 && relations.every((relation) => !relation.canDrop)}
        loading={loading || running}
        changes={inRelations || opened !== undefined}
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
        actions={
          opened && (
            <>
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
              {divider}
            </>
          )
        }
      >
        {tableId !== null ? (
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
          </>
        ) : schemas.length > 1 ? (
          <OptionSelect
            label="Schema"
            icon={<FolderIcon className="text-muted-foreground" />}
            className="min-w-0 gap-1.5 border-transparent px-1.5 text-[13px] font-medium shadow-none data-[size=sm]:h-6 dark:bg-transparent"
            options={schemas.map((node) => ({ label: node.label, value: node.id }))}
            value={current.id}
            onValueChange={(next) => {
              setSelected(nothingSelected);
              navigate({ schemaId: next, tableId: null, itemId: null });
            }}
          />
        ) : (
          <span className="flex min-w-0 items-center gap-1.5 px-1.5 text-[13px] font-medium">
            <FolderIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{current.label}</span>
          </span>
        )}
      </StructureToolbar>
      {error !== null && <TableError title="Could Not Load the Structure" message={error} />}
      {structure && opened && table ? (
        <TablePage
          key={opened.id}
          relation={opened}
          table={table}
          section={tableSection.tableId === opened.id ? tableSection.section : "columns"}
          nodes={findNode(schema, opened.id)?.children ?? noNodes}
          names={names}
          triggers={triggers}
          support={structure.support}
          counts={counts}
          permissions={
            managesUsers ? (
              <PermissionsPanel
                connectionId={connection.id}
                production={connection.environment === "production"}
                subject={opened.id}
                rows="users"
                reloads={reloads}
                load={() => loadTableAccess(connection.id, opened.id)}
                search={permissionSearch}
                onSearchClear={() => {
                  setPermissionSearch("");
                }}
                edits={edits.of(opened.id)}
                onEditsChange={editPermissions}
              />
            ) : null
          }
          permissionSearch={permissionSearch}
          onPermissionSearchChange={setPermissionSearch}
          selected={selectedColumns}
          onSectionChange={(section) => {
            setTableSection({ tableId: opened.id, section });
          }}
          onSelectedChange={setSelectedColumns}
          onEdit={setForm}
          onDrop={setRequest}
          onOpenTable={openTable}
          onOpenFunction={openFunction}
        />
      ) : tableId !== null || structure === null ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          {loading && <Spinner aria-label="Loading structure" />}
        </div>
      ) : (
        <SchemaPage
          schemaId={current.id}
          section={location.section}
          itemId={location.itemId}
          relations={relations}
          objects={objects}
          objectsError={objectsError}
          search={search}
          canCreate={structure.canCreate}
          onSearchChange={setSearch}
          onNavigate={goTo}
          onNewTable={() => {
            setForm({ kind: "createTable", schemaId: current.id });
          }}
        >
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
        </SchemaPage>
      )}
      <StatusBar>
        {connection.environment === "production" && <ProductionBadge />}
        {opened ? (
          <>
            <span className="flex items-center gap-1.5">
              Rows
              <span className="text-foreground">
                <RowCount relation={opened} counts={counts} />
              </span>
            </span>
            {openedSize !== null && (
              <span>
                Size <span className="text-foreground">{formatBytes(openedSize)}</span>
              </span>
            )}
          </>
        ) : (
          structure?.properties.map((property) => (
            <span key={property.label} className="min-w-0 truncate">
              {property.label} <span className="text-foreground">{property.value}</span>
            </span>
          ))
        )}
        {tableId === null && (
          <span className="ml-auto flex shrink-0 items-center gap-4">
            {inRelations && targets.length > 0 && (
              <span>{targets.length.toLocaleString("en-US")} selected</span>
            )}
            <span>{count(tables, "table", "tables")}</span>
            {relations.length > tables && (
              <span>{count(relations.length - tables, "view", "views")}</span>
            )}
            {size > 0 && <span>{formatBytes(size)}</span>}
          </span>
        )}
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
