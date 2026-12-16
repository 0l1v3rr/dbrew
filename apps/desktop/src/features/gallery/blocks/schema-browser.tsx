import { DatabaseIcon, RefreshCwIcon, SearchIcon } from "lucide-react";
import { useState } from "react";
import { TreeView } from "@/components/tree-view/tree-view.tsx";
import { Button } from "@/components/ui/button.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { SchemaNodeMenu } from "@/features/connections/schema-node-menu.tsx";
import type { SchemaNode } from "@/features/connections/types.ts";
import { demoSchema } from "@/features/demo/demo-schema.ts";
import { cn } from "@/lib/utils.ts";

export type SchemaBrowserProps = {
  onOpenTable?: (node: SchemaNode) => void;
  className?: string;
};

export function SchemaBrowser({ onOpenTable, className }: SchemaBrowserProps): React.JSX.Element {
  const [filter, setFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>("public.orders");

  return (
    <div className={cn("flex min-h-0 flex-col gap-2", className)}>
      <div className="flex items-center gap-2 px-1">
        <DatabaseIcon className="size-4 text-muted-foreground" />
        <span className="truncate text-sm font-medium">shop</span>
        <Button variant="ghost" size="icon-xs" aria-label="Refresh Schema" className="ml-auto">
          <RefreshCwIcon />
        </Button>
      </div>
      <InputGroup className="h-8">
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
        <InputGroupInput
          placeholder="Filter"
          aria-label="Filter schema"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value);
          }}
        />
      </InputGroup>
      <ScrollArea className="min-h-0 flex-1">
        <TreeView
          nodes={demoSchema}
          label="Schema"
          filter={filter}
          selectedId={selectedId}
          defaultExpandedIds={["public", "public.orders"]}
          onSelect={(node) => {
            setSelectedId(node.id);
          }}
          onActivate={(node) => {
            if (node.kind === "table") {
              onOpenTable?.(node);
            }
          }}
          contextMenu={(node) => <SchemaNodeMenu node={node} onOpen={onOpenTable} />}
        />
      </ScrollArea>
    </div>
  );
}
