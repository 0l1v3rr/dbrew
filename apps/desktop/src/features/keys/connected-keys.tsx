import { FilterIcon, KeyRoundIcon, PlusIcon, RotateCwIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { OptionSelect } from "@/components/option-select.tsx";
import { PanelHandle } from "@/components/panel-handle.tsx";
import { ProductionBadge } from "@/components/production-badge.tsx";
import { Shortcut } from "@/components/shortcut.tsx";
import { StatusBar } from "@/components/status-bar.tsx";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable.tsx";
import { Separator } from "@/components/ui/separator.tsx";
import { Spinner } from "@/components/ui/spinner.tsx";
import { toast } from "@/components/ui/toast.tsx";
import type { Connection } from "@/features/connections/types.ts";
import { changeKey, type KeyChange, type KeyKind, loadKeys } from "@/features/keys/api.ts";
import { describeKeyChange } from "@/features/keys/key-change-model.ts";
import { KeyDialog, type KeyRequest } from "@/features/keys/key-dialog.tsx";
import { allKinds, keyKindOptions, toKeyKind } from "@/features/keys/key-kinds.ts";
import { KeyList } from "@/features/keys/key-list.tsx";
import { mergeKeys } from "@/features/keys/key-model.ts";
import { KeyPage } from "@/features/keys/key-page.tsx";
import { useKeyEdits } from "@/features/keys/use-key-edits.ts";
import { usePages } from "@/features/keys/use-pages.ts";
import { SectionEmpty } from "@/features/structure/section-empty.tsx";
import { TableError } from "@/features/table/table-error.tsx";

export type KeysLocation = {
  /** A part of the name, or a pattern with wildcards. */
  filter: string;
  keyKind: KeyKind | null;
  /** The name of the key that is open. */
  key: string | null;
};

export type ConnectedKeysProps = {
  connection: Connection;
  location: KeysLocation;
  onNavigate: (location: Partial<KeysLocation>) => void;
  /** Loads the number of keys in the sidebar again. */
  onRefreshConnection: () => void;
  onPendingCountChange: (count: number) => void;
};

export function ConnectedKeys({
  connection,
  location,
  onNavigate,
  onRefreshConnection,
  onPendingCountChange,
}: ConnectedKeysProps): React.JSX.Element {
  const { filter, keyKind, key } = location;
  const [draft, setDraft] = useState(filter);
  const [version, setVersion] = useState(0);
  const [request, setRequest] = useState<KeyRequest | null>(null);
  const edits = useKeyEdits();
  const production = connection.environment === "production";
  const reportPendingCount = useEffectEvent(onPendingCountChange);
  const keys = usePages({
    subject: `${keyKind ?? allKinds} ${filter}`,
    load: (cursor) => loadKeys(connection.id, filter, keyKind, cursor),
    merge: mergeKeys,
    cursorOf: (page) => page.cursor,
  });

  useEffect(() => {
    reportPendingCount(edits.count);
  }, [edits.count]);
  useEffect(
    () => () => {
      reportPendingCount(0);
    },
    [],
  );

  const reloadKeys = (): void => {
    keys.reload();
    onRefreshConnection();
  };

  const run = async (change: KeyChange, commands: string): Promise<void> => {
    await changeKey(connection.id, change, commands);
    toast.add({ title: describeKeyChange(change), type: "success" });
    if (change.kind !== "expire") {
      edits.discard(change.key);
    }
    switch (change.kind) {
      case "create":
        onNavigate({ key: change.key });
        reloadKeys();
        break;
      case "rename":
        onNavigate({ key: change.to });
        reloadKeys();
        break;
      case "delete":
        if (key === change.key) {
          onNavigate({ key: null });
        }
        reloadKeys();
        break;
      case "expire":
      case "setText":
      case "setEntries":
        setVersion((current) => current + 1);
    }
  };

  const clearFilter = (): void => {
    setDraft("");
    onNavigate({ filter: "", keyKind: null });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-9 shrink-0 items-center gap-1 border-b pr-1.5 pl-3">
        <FilterIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <input
          aria-label="Filter keys"
          placeholder="cart or shop:cart:*"
          spellCheck={false}
          autoComplete="off"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              onNavigate({ filter: draft.trim() });
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent px-2 font-mono text-[13px] outline-none placeholder:text-muted-foreground"
        />
        {draft.trim() !== filter && (
          <span className="flex shrink-0 items-center gap-1.5 px-1 text-xs text-muted-foreground">
            <Shortcut keys={["enter"]} />
            <span className="max-lg:hidden">to apply</span>
          </span>
        )}
        <TooltipIconButton
          label="Clear Filter"
          size="icon-xs"
          className="text-muted-foreground"
          disabled={draft === "" && filter === "" && keyKind === null}
          onClick={clearFilter}
        >
          <XIcon />
        </TooltipIconButton>
        <OptionSelect
          label="Type"
          className="border-transparent text-xs shadow-none data-[size=sm]:h-6 dark:bg-transparent"
          options={keyKindOptions}
          value={keyKind ?? allKinds}
          onValueChange={(value) => {
            onNavigate({ keyKind: toKeyKind(value) });
          }}
        />
        <Separator
          orientation="vertical"
          className="mx-1 data-vertical:h-4 data-vertical:self-center"
        />
        <TooltipIconButton
          label="New Key"
          size="xs"
          variant="outline"
          onClick={() => {
            setRequest({ kind: "create" });
          }}
        >
          <PlusIcon data-icon="inline-start" />
          <span className="max-lg:hidden">New Key</span>
        </TooltipIconButton>
        <TooltipIconButton
          label="Reload All"
          size="icon-xs"
          disabled={keys.loading}
          onClick={() => {
            reloadKeys();
            setVersion((current) => current + 1);
          }}
        >
          {keys.loading ? <Spinner /> : <RotateCwIcon />}
        </TooltipIconButton>
      </div>
      {keys.error !== null && <TableError title="Could Not Load the Keys" message={keys.error} />}
      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
        <ResizablePanel defaultSize={320} minSize={200} maxSize={640}>
          {keys.data === null ? (
            <div className="flex h-full items-center justify-center">
              {keys.loading && <Spinner aria-label="Loading keys" />}
            </div>
          ) : (
            <KeyList
              key={`${keyKind ?? allKinds} ${filter}`}
              keys={keys.data.keys}
              selected={key}
              filtered={filter !== "" || keyKind !== null}
              hasMore={keys.hasMore}
              loadingMore={keys.loadingMore}
              onOpen={(name) => {
                onNavigate({ key: name });
              }}
              onRequest={setRequest}
              onLoadMore={keys.loadMore}
              onClearFilter={clearFilter}
            />
          )}
        </ResizablePanel>
        <PanelHandle />
        <ResizablePanel minSize={240}>
          {key === null ? (
            <div className="flex h-full flex-col">
              <SectionEmpty
                icon={<KeyRoundIcon />}
                title="No Key Selected"
                description="Pick a key on the left to see its value."
              />
            </div>
          ) : (
            <KeyPage
              connectionId={connection.id}
              name={key}
              version={version}
              edits={edits}
              onRequest={setRequest}
            />
          )}
        </ResizablePanel>
      </ResizablePanelGroup>
      {production && (
        <StatusBar>
          <ProductionBadge />
        </StatusBar>
      )}
      {request && (
        <KeyDialog
          connectionId={connection.id}
          production={production}
          request={request}
          onRun={run}
          onClose={() => {
            setRequest(null);
          }}
        />
      )}
    </div>
  );
}
