import { CircleCheckIcon, PlayIcon, SquareIcon, SquareTerminalIcon } from "lucide-react";
import { useMemo, useRef } from "react";
import { DataGrid } from "@/components/data-grid/data-grid.tsx";
import { CodeViewer } from "@/components/sql-editor/code-viewer.tsx";
import { PanelHandle } from "@/components/panel-handle.tsx";
import { ProductionBadge } from "@/components/production-badge.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { SqlEditor, type SqlEditorHandle } from "@/components/sql-editor/sql-editor.tsx";
import { StatusBar } from "@/components/status-bar.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { NotConnected } from "@/features/connections/not-connected.tsx";
import { type Connection, connectionName } from "@/features/connections/types.ts";
import { useEngines } from "@/features/engines/use-engines.ts";
import { isJson } from "@/features/keys/key-model.ts";
import { describeResult, resultText, toResultGrid } from "@/features/query/query-result.ts";
import { toSqlTables } from "@/features/query/query-tabs.ts";
import { SampleBar } from "@/features/query/sample-bar.tsx";
import { findSchemaNode } from "@/features/query/sample-statements.ts";
import { UnfilteredWritesDialog } from "@/features/query/unfiltered-writes-dialog.tsx";
import { useQueryRun } from "@/features/query/use-query-run.ts";
import { usePreferences } from "@/features/settings/use-preferences.ts";
import { TableError } from "@/features/table/table-error.tsx";

export type QueryViewProps = {
  connection: Connection;
  table: string | null;
  sql: string;
  onSqlChange: (sql: string) => void;
  onConnect: () => void;
  onRefreshConnection: () => void;
};

const saveDelay = 500;

export function QueryView({
  connection,
  table,
  sql,
  onSqlChange,
  onConnect,
  onRefreshConnection,
}: QueryViewProps): React.JSX.Element {
  const { fontSize, lineNumbers } = usePreferences();
  const editor = useRef<SqlEditorHandle>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const query = useQueryRun(connection.id, (result) => {
    if (result.columns.length === 0) {
      onRefreshConnection();
    }
  });
  const { status } = connection;
  const { result } = query;
  const tables = useMemo(() => toSqlTables(connection.schema), [connection.schema]);
  const language = useEngines().find((engine) => engine.id === connection.engine)?.language;
  const text = result && resultText(result);
  const grid = useMemo(() => (result ? toResultGrid(result) : null), [result]);
  const sampleTable = useMemo(
    () => (table === null ? null : findSchemaNode(connection.schema, table)),
    [connection.schema, table],
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <ResizablePanelGroup orientation="vertical" className="min-h-0 flex-1">
        <ResizablePanel defaultSize="40" minSize="15">
          <div className="flex h-full flex-col">
            <div className="flex h-10 shrink-0 items-center gap-2 border-b px-2">
              <TooltipIconButton
                label="Run Statement"
                shortcut={["mod", "enter"]}
                variant="default"
                size="sm"
                disabled={status !== "connected" || query.running}
                onClick={() => {
                  editor.current?.run();
                }}
              >
                {query.running ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <PlayIcon data-icon="inline-start" />
                )}
                Run
              </TooltipIconButton>
              <TooltipIconButton
                label="Stop Query"
                variant="outline"
                size="sm"
                disabled={!query.running}
                onClick={query.stop}
              >
                <SquareIcon data-icon="inline-start" />
                Stop
              </TooltipIconButton>
            </div>
            <SqlEditor
              ref={editor}
              defaultValue={sql}
              language={language}
              schema={tables}
              lineNumbers={lineNumbers}
              fontSize={fontSize}
              aria-label="Query editor"
              className="min-h-0 flex-1"
              onChange={(next) => {
                clearTimeout(saveTimer.current);
                saveTimer.current = setTimeout(() => {
                  onSqlChange(next);
                }, saveDelay);
              }}
              onRun={query.run}
            />
            {sampleTable && (
              <SampleBar
                table={sampleTable}
                onPick={(statement) => {
                  editor.current?.append(statement);
                }}
              />
            )}
          </div>
        </ResizablePanel>
        <PanelHandle />
        <ResizablePanel defaultSize="60" minSize="20">
          <div className="flex h-full flex-col">
            {status === "disconnected" || status === "failed" ? (
              <NotConnected
                message={
                  connection.error ?? `Connect to ${connectionName(connection)} to run queries.`
                }
                onConnect={onConnect}
              />
            ) : (
              <>
                {query.error !== null && (
                  <TableError
                    title={query.stopped ? "Query Stopped" : "Query Failed"}
                    message={query.error}
                  />
                )}
                {text !== null && (
                  <div className="min-h-0 flex-1">
                    <CodeViewer
                      value={text}
                      language={isJson(text) ? "json" : "plaintext"}
                      fill
                      aria-label="Result"
                    />
                  </div>
                )}
                {text === null && grid !== null && grid.columns.length > 0 && (
                  <DataGrid
                    className="min-h-0 flex-1"
                    columns={grid.columns}
                    rows={grid.rows}
                    fontSize={fontSize}
                    emptyMessage="The statement returned no rows."
                  />
                )}
                {result !== null && result.columns.length === 0 && (
                  <Empty className="min-h-0 flex-1">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <CircleCheckIcon />
                      </EmptyMedia>
                      <EmptyTitle>Done</EmptyTitle>
                      <EmptyDescription>{describeResult(result)}</EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                )}
                {result === null && query.error === null && (
                  <Empty className="min-h-0 flex-1">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <SquareTerminalIcon />
                      </EmptyMedia>
                      <EmptyTitle>No Results Yet</EmptyTitle>
                      <EmptyDescription>
                        Run runs the statement under the cursor, or the selection.
                      </EmptyDescription>
                    </EmptyHeader>
                    <EmptyContent>
                      <Shortcut keys={["mod", "enter"]} />
                    </EmptyContent>
                  </Empty>
                )}
              </>
            )}
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
      <UnfilteredWritesDialog
        statements={query.unfiltered}
        production={connection.environment === "production"}
        onRun={query.runAnyway}
        onCancel={query.cancel}
      />
      <StatusBar>
        {connection.environment === "production" && <ProductionBadge />}
        <span className="ml-auto flex items-center gap-4">
          {query.milliseconds !== null && <span>{query.milliseconds} ms</span>}
          {result !== null && <span className="text-foreground">{describeResult(result)}</span>}
        </span>
      </StatusBar>
    </div>
  );
}
