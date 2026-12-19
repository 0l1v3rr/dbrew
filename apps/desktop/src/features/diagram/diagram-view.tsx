import { SearchXIcon, Table2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { ProductionBadge } from "@/components/production-badge.tsx";
import { StatusBar } from "@/components/status-bar.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { toast } from "@/components/ui/toast.tsx";
import { NotConnected } from "@/features/connections/not-connected.tsx";
import { type Connection, connectionName } from "@/features/connections/types.ts";
import { saveImage } from "@/features/diagram/api.ts";
import { DiagramCanvas } from "@/features/diagram/diagram-canvas.tsx";
import { renderDiagramImage } from "@/features/diagram/diagram-image.ts";
import { layoutTables } from "@/features/diagram/diagram-layout.ts";
import { DiagramMenu } from "@/features/diagram/diagram-menu.tsx";
import {
  type DiagramLayout,
  type DiagramTable,
  searchTables,
  toDiagramTables,
  visibleTables,
} from "@/features/diagram/diagram-model.ts";
import { buildScene, sceneBounds, tableHeight } from "@/features/diagram/diagram-scene.ts";
import { DiagramTablesMenu } from "@/features/diagram/diagram-tables-menu.tsx";
import { DiagramToolbar } from "@/features/diagram/diagram-toolbar.tsx";
import { useDiagramTheme } from "@/features/diagram/use-diagram-theme.ts";
import { useDiagramData } from "@/features/diagram/use-diagram-data.ts";
import {
  fitViewport,
  type Point,
  startViewport,
  type Size,
  type Viewport,
  zoomAt,
} from "@/features/diagram/viewport.ts";
import { TableError } from "@/features/table/table-error.tsx";
import { errorMessage } from "@/lib/error-message.ts";

export type DiagramViewProps = {
  connection: Connection;
  layout: DiagramLayout;
  onLayoutChange: (layout: DiagramLayout) => void;
  onOpenTable: (table: DiagramTable) => void;
  onNewQuery: (table: DiagramTable) => void;
  onConnect: () => void;
};

function count(value: number, one: string, many: string): string {
  return `${value.toLocaleString("en-US")} ${value === 1 ? one : many}`;
}

export function DiagramView({
  connection,
  layout,
  onLayoutChange,
  onOpenTable,
  onNewQuery,
  onConnect,
}: DiagramViewProps): React.JSX.Element {
  const { status, schema } = connection;
  const { hiddenTables, keysOnly, positions } = layout;
  const { keys, details, error, loading } = useDiagramData(
    connection.id,
    schema,
    status === "connected",
  );
  const theme = useDiagramTheme();
  const [search, setSearch] = useState("");
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [chosenView, setChosenView] = useState<Viewport | "fit" | null>(null);
  const [dragged, setDragged] = useState<{ tableId: string; position: Point } | null>(null);
  const [saving, setSaving] = useState(false);

  const tables = useMemo(() => toDiagramTables(schema, keys, details), [schema, keys, details]);
  const arranged = useMemo(
    () => visibleTables(tables, hiddenTables, keysOnly),
    [tables, hiddenTables, keysOnly],
  );
  const automatic = useMemo(
    () =>
      layoutTables(
        arranged.map((table) => ({ id: table.id, height: tableHeight(table.columns.length) })),
        keys,
      ),
    [arranged, keys],
  );
  const scene = useMemo(
    () =>
      buildScene(
        searchTables(arranged, search),
        (id) => (dragged?.tableId === id ? dragged.position : (positions[id] ?? automatic.get(id))),
        keys,
        dragged?.tableId,
      ),
    [arranged, search, dragged, positions, automatic, keys],
  );
  const bounds = useMemo(() => sceneBounds(scene.tables), [scene.tables]);
  const view =
    chosenView === null
      ? startViewport(bounds, size)
      : chosenView === "fit"
        ? fitViewport(bounds, size)
        : chosenView;
  const empty = scene.tables.length === 0;

  const fit = (): void => {
    setChosenView("fit");
  };

  const autoLayout = (): void => {
    onLayoutChange({ ...layout, positions: {} });
    setChosenView(null);
  };

  const showAllTables = (): void => {
    onLayoutChange({ ...layout, hiddenTables: [] });
  };

  const save = async (): Promise<void> => {
    setSaving(true);
    try {
      const image = await renderDiagramImage(scene, theme);
      const path = await saveImage(`${connectionName(connection)}-diagram.png`, image);
      if (path !== null) {
        toast.add({ title: "Saved the Diagram", description: path, type: "success" });
      }
    } catch (failure) {
      toast.add({
        title: "Could not save the diagram",
        description: errorMessage(failure),
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  if (status !== "connected") {
    return status === "connecting" ? (
      <div className="flex h-full items-center justify-center">
        <Spinner aria-label="Connecting" />
      </div>
    ) : (
      <NotConnected
        message={connection.error ?? `Connect to ${connectionName(connection)} to see its diagram.`}
        onConnect={onConnect}
      />
    );
  }

  return (
    <div className="flex h-full flex-col">
      <DiagramToolbar
        search={search}
        keysOnly={keysOnly}
        zoom={view.zoom}
        disabled={empty}
        saving={saving}
        onSearchChange={(next) => {
          setSearch(next);
          setChosenView(null);
        }}
        onKeysOnlyChange={(next) => {
          onLayoutChange({ ...layout, keysOnly: next });
        }}
        onZoom={(factor) => {
          setChosenView(zoomAt(view, factor, { x: size.width / 2, y: size.height / 2 }));
        }}
        onZoomReset={() => {
          setChosenView(zoomAt(view, 1 / view.zoom, { x: size.width / 2, y: size.height / 2 }));
        }}
        onFit={fit}
        onAutoLayout={autoLayout}
        onSaveImage={() => void save()}
      >
        <DiagramTablesMenu
          tables={tables}
          hiddenTables={hiddenTables}
          onChange={(next) => {
            onLayoutChange({ ...layout, hiddenTables: next });
          }}
        />
      </DiagramToolbar>
      {error !== null && <TableError title="Could Not Load the Keys and Indexes" message={error} />}
      {loading && keys.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <Spinner aria-label="Loading diagram" />
        </div>
      ) : empty ? (
        <Empty className="min-h-0 flex-1">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              {tables.length === 0 ? <Table2Icon /> : <SearchXIcon />}
            </EmptyMedia>
            <EmptyTitle>
              {tables.length === 0
                ? "No Tables"
                : arranged.length === 0
                  ? "All Tables Are Hidden"
                  : "No Matches"}
            </EmptyTitle>
            <EmptyDescription>
              {tables.length === 0
                ? "This database has no tables to draw."
                : arranged.length === 0
                  ? "Show the tables again to see the diagram."
                  : "No table or field matches the search."}
            </EmptyDescription>
          </EmptyHeader>
          {tables.length > 0 && (
            <EmptyContent>
              {arranged.length === 0 ? (
                <Button size="sm" variant="outline" onClick={showAllTables}>
                  Show All Tables
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch("");
                  }}
                >
                  Clear Search
                </Button>
              )}
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <DiagramCanvas
          scene={scene}
          view={view}
          size={size}
          theme={theme}
          label={`Diagram of ${connectionName(connection)}`}
          onResize={setSize}
          onViewChange={setChosenView}
          onTableDrag={(tableId, position) => {
            setChosenView(view);
            setDragged({ tableId, position });
          }}
          onTableDrop={() => {
            if (dragged) {
              onLayoutChange({
                ...layout,
                positions: {
                  ...positions,
                  [dragged.tableId]: {
                    x: Math.round(dragged.position.x),
                    y: Math.round(dragged.position.y),
                  },
                },
              });
            }
            setDragged(null);
          }}
          onOpenTable={onOpenTable}
          menu={(table) => (
            <DiagramMenu
              table={table}
              hasHiddenTables={hiddenTables.length > 0}
              onOpenTable={onOpenTable}
              onNewQuery={onNewQuery}
              onHideTable={(hidden) => {
                onLayoutChange({ ...layout, hiddenTables: [...hiddenTables, hidden.id] });
              }}
              onShowAllTables={showAllTables}
              onFit={fit}
              onAutoLayout={autoLayout}
              onSaveImage={() => void save()}
            />
          )}
        />
      )}
      <StatusBar>
        {connection.environment === "production" && <ProductionBadge />}
        <span className="ml-auto flex items-center gap-4">
          <span>
            {scene.tables.length === tables.length
              ? count(tables.length, "table", "tables")
              : `${scene.tables.length.toLocaleString("en-US")} of ${count(tables.length, "table", "tables")}`}
          </span>
          <span>{count(scene.edges.length, "relation", "relations")}</span>
        </span>
      </StatusBar>
    </div>
  );
}
