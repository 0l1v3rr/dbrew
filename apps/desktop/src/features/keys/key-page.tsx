import { CircleHelpIcon, CopyIcon, KeyRoundIcon, RotateCwIcon } from "lucide-react";
import { RowActionsMenu } from "@/components/row-actions-menu.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { type KeyChange, loadKey } from "@/features/keys/api.ts";
import { entriesChange } from "@/features/keys/key-change-model.ts";
import type { KeyRequest } from "@/features/keys/key-dialog.tsx";
import { KeyMenuItems } from "@/features/keys/key-menu-items.tsx";
import type { KeyEditsStore } from "@/features/keys/use-key-edits.ts";
import { keyKinds } from "@/features/keys/key-kinds.ts";
import { mergeRows, rowsCursor } from "@/features/keys/key-model.ts";
import { KeyRowsContent } from "@/features/keys/key-rows-content.tsx";
import { KeyTextContent } from "@/features/keys/key-text-content.tsx";
import { KeyTtl } from "@/features/keys/key-ttl.tsx";
import { usePages } from "@/features/keys/use-pages.ts";
import { SectionEmpty } from "@/features/structure/section-empty.tsx";
import { formatBytes } from "@/features/structure/structure-model.ts";
import { TableError } from "@/features/table/table-error.tsx";
import { copyText } from "@/lib/copy-text.ts";

export type KeyPageProps = {
  connectionId: string;
  name: string;
  /** Another number reads the key again. */
  version: number;
  edits: KeyEditsStore;
  onRequest: (request: KeyRequest) => void;
};

/** One key: what it is, how long it lives and what is in it. */
export function KeyPage({
  connectionId,
  name,
  version,
  edits,
  onRequest,
}: KeyPageProps): React.JSX.Element {
  const value = usePages({
    subject: name,
    version,
    load: (cursor) => loadKey(connectionId, name, cursor),
    merge: mergeRows,
    cursorOf: rowsCursor,
  });
  const { data } = value;
  const kind = data && keyKinds[data.kind];
  const Icon = kind?.icon ?? KeyRoundIcon;
  const { text, entries } = edits.of(name);

  const review = (change: KeyChange | null): void => {
    if (change) {
      onRequest({ kind: "review", change });
    }
  };

  return (
    <article aria-label={name} className="flex h-full min-w-0 flex-col">
      <header className="flex h-10 shrink-0 items-center gap-2 border-b pr-1.5 pl-3 text-xs text-muted-foreground">
        <Icon aria-hidden className="size-4 shrink-0" />
        <h3 title={name} className="min-w-0 truncate font-mono text-[13px] text-foreground">
          {name}
        </h3>
        {data && kind && (
          <Badge variant="secondary">{data.kind === "other" ? data.typeName : kind.label}</Badge>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1">
          {data && data.ttlMs !== null && (
            <KeyTtl expiresAt={value.loadedAt + data.ttlMs} onExpire={value.reload} />
          )}
          {data && data.sizeBytes !== null && (
            <span title="Memory the key takes" className="px-1.5 whitespace-nowrap">
              {formatBytes(data.sizeBytes)}
            </span>
          )}
          <TooltipIconButton
            label="Copy Value"
            side="bottom"
            size="icon-xs"
            disabled={data?.content.type !== "text"}
            onClick={() => {
              if (data?.content.type === "text") {
                void copyText(data.content.text, `the value of ${name}`);
              }
            }}
          >
            <CopyIcon />
          </TooltipIconButton>
          <TooltipIconButton
            label="Reload Key"
            side="bottom"
            size="icon-xs"
            disabled={value.loading}
            onClick={value.reload}
          >
            {value.loading ? <Spinner /> : <RotateCwIcon />}
          </TooltipIconButton>
          <RowActionsMenu label="Key Actions" className="opacity-100">
            <KeyMenuItems name={name} onRequest={onRequest} />
          </RowActionsMenu>
        </div>
      </header>
      {value.error !== null && <TableError title="Could Not Read the Key" message={value.error} />}
      {data?.content.type === "text" && (
        <KeyTextContent
          name={name}
          content={data.content}
          edited={text}
          onEdit={(next) => {
            edits.setText(name, next);
          }}
          onReview={() => {
            if (data.content.type === "text" && text !== null) {
              review({ kind: "setText", key: name, from: data.content.text, to: text });
            }
          }}
        />
      )}
      {data?.content.type === "rows" && (
        <KeyRowsContent
          key={name}
          kind={data.kind}
          content={data.content}
          changes={entries}
          onChange={(action) => {
            edits.changeEntries(name, action);
          }}
          onReview={() => {
            if (data.content.type === "rows") {
              review(entriesChange(name, data.content, entries));
            }
          }}
          loadingMore={value.loadingMore}
          onLoadMore={value.loadMore}
        />
      )}
      {data?.content.type === "unsupported" && (
        <SectionEmpty
          icon={<CircleHelpIcon />}
          title="Cannot Show This Type"
          description={`DBrew does not show the content of ${data.typeName} keys yet.`}
        />
      )}
      {data === null && value.loading && (
        <div className="flex min-h-0 flex-1 items-center justify-center">
          <Spinner aria-label="Loading the key" />
        </div>
      )}
    </article>
  );
}
