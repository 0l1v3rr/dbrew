import { KeyRoundIcon, SearchXIcon } from "lucide-react";
import { useMemo } from "react";
import { TreeView } from "@/components/tree-view/tree-view.tsx";
import { Button } from "@/components/ui/button.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import type { KeyRequest } from "@/features/keys/key-dialog.tsx";
import type { KeyEntry } from "@/features/keys/api.ts";
import { type KeyNode, keyNodeId, toKeyTree } from "@/features/keys/key-model.ts";
import { KeyNodeMenu } from "@/features/keys/key-node-menu.tsx";
import { LoadMoreBar } from "@/features/keys/load-more-bar.tsx";
import { SectionEmpty } from "@/features/structure/section-empty.tsx";
import { plural } from "@/features/users/access-model.ts";

export type KeyListProps = {
  keys: readonly KeyEntry[];
  selected: string | null;
  /** There is a filter, so more keys may exist than the ones that match. */
  filtered: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onOpen: (name: string) => void;
  onRequest: (request: KeyRequest) => void;
  onLoadMore: () => void;
  onClearFilter: () => void;
};

/** The keys that are loaded, grouped by the parts of their names. */
export function KeyList({
  keys,
  selected,
  filtered,
  hasMore,
  loadingMore,
  onOpen,
  onRequest,
  onLoadMore,
  onClearFilter,
}: KeyListProps): React.JSX.Element {
  const nodes = useMemo(() => toKeyTree(keys), [keys]);
  const open = (node: KeyNode): void => {
    if (node.key) {
      onOpen(node.key.name);
    }
  };
  const count = plural(keys.length, "key", "keys");

  return (
    <div className="flex h-full flex-col">
      {nodes.length > 0 ? (
        <ScrollArea className="min-h-0 flex-1">
          <TreeView
            nodes={nodes}
            label="Keys"
            selectedId={selected === null ? null : keyNodeId(selected)}
            defaultExpandedIds={nodes.length === 1 ? nodes.map((node) => node.id) : []}
            onSelect={open}
            onActivate={open}
            contextMenu={(node) => (
              <KeyNodeMenu node={node} onOpen={onOpen} onRequest={onRequest} />
            )}
            className="p-1.5"
          />
        </ScrollArea>
      ) : hasMore ? (
        <SectionEmpty
          icon={<SearchXIcon />}
          title="Nothing Found Yet"
          description="No key matches in the part of the database that was searched so far."
        />
      ) : filtered ? (
        <SectionEmpty
          icon={<SearchXIcon />}
          title="No Matches"
          description="No key matches the filter."
          action={
            <Button size="sm" variant="outline" onClick={onClearFilter}>
              Clear Filter
            </Button>
          }
        />
      ) : (
        <SectionEmpty
          icon={<KeyRoundIcon />}
          title="No Keys"
          description="This database is empty."
        />
      )}
      <LoadMoreBar
        label={hasMore ? `First ${count}` : count}
        hasMore={hasMore}
        loading={loadingMore}
        onLoadMore={onLoadMore}
      />
    </div>
  );
}
