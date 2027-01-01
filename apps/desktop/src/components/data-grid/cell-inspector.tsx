import { CopyIcon, MousePointerClickIcon } from "lucide-react";
import { lazy, Suspense } from "react";
import { formatJsonText } from "@/components/data-grid/json-text.ts";
import type { DataGridSelection } from "@/components/data-grid/types.ts";
import { Badge } from "@/components/ui/badge.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { ForeignKeyIcon } from "@/components/foreign-key-icon.tsx";
import { PrimaryKeyIcon } from "@/components/primary-key-icon.tsx";

const CodeViewer = lazy(async () => ({
  default: (await import("@/components/sql-editor/code-viewer.tsx")).CodeViewer,
}));

export type CellInspectorProps = {
  cell: DataGridSelection["cell"];
};

export function CellInspector({ cell }: CellInspectorProps): React.JSX.Element {
  if (!cell) {
    return (
      <Empty className="h-full">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MousePointerClickIcon />
          </EmptyMedia>
          <EmptyTitle>No Cell Selected</EmptyTitle>
          <EmptyDescription>Select a cell to see its full value.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const { column, value } = cell;
  const text = value !== null && column.type === "json" ? formatJsonText(value) : value;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2 border-b px-3 py-2">
        <span className="truncate font-mono text-xs font-medium">{column.title}</span>
        <Badge variant="secondary">{column.type}</Badge>
        {column.primaryKey && (
          <Badge variant="outline">
            <PrimaryKeyIcon data-icon="inline-start" />
            Primary Key
          </Badge>
        )}
        {column.foreignKey && (
          <Badge variant="outline">
            <ForeignKeyIcon data-icon="inline-start" />
            Foreign Key
          </Badge>
        )}
        <Button
          variant="ghost"
          size="icon-xs"
          className="ml-auto"
          aria-label="Copy Value"
          disabled={text === null}
          onClick={() => {
            if (text !== null) {
              void navigator.clipboard.writeText(text);
            }
          }}
        >
          <CopyIcon />
        </Button>
      </header>
      <ScrollArea className="min-h-0 flex-1">
        {text === null ? (
          <p className="p-3 font-mono text-xs text-muted-foreground italic">NULL</p>
        ) : column.type === "json" ? (
          <Suspense fallback={<Skeleton className="m-3 h-24" />}>
            <CodeViewer value={text} language="json" maxHeight={640} aria-label={column.title} />
          </Suspense>
        ) : (
          <pre className="p-3 font-mono text-xs break-all whitespace-pre-wrap">{text}</pre>
        )}
      </ScrollArea>
    </div>
  );
}
