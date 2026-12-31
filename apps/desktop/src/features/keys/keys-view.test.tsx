import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/ui/toast.tsx";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import type { Connection } from "@/features/connections/types.ts";
import type { KeyPage, KeyValue } from "@/features/keys/api.ts";
import type { KeysLocation } from "@/features/keys/connected-keys.tsx";
import { KeysView } from "@/features/keys/keys-view.tsx";
import { mockCommands } from "@/test/tauri.ts";

const connection: Connection = {
  id: "c1",
  name: "Cache",
  engine: "redis",
  host: "localhost",
  database: "0",
  aiAccess: "read",
  config: {
    endpoint: { kind: "server", host: "localhost", port: 6379, ssh: null },
    authMethod: "password",
    values: { database: 0 },
    savedSecrets: [],
  },
  schema: [{ id: "0", label: "Database 0", kind: "keys" }],
  status: "connected",
};

const firstPage: KeyPage = {
  keys: [
    { name: "shop:cart:1", kind: "list" },
    { name: "shop:cart:2", kind: "list" },
    { name: "shop:session", kind: "string" },
  ],
  cursor: "7",
};

function unsupported(values: Partial<KeyValue> = {}): KeyValue {
  return {
    kind: "other",
    typeName: "TSDB-TYPE",
    ttlMs: null,
    sizeBytes: 2048,
    content: { type: "unsupported" },
    ...values,
  };
}

type KeysProps = {
  start: Partial<KeysLocation>;
  onRefreshConnection: () => void;
  onPendingCountChange: (count: number) => void;
};

function Keys({ start, onRefreshConnection, onPendingCountChange }: KeysProps): React.JSX.Element {
  const [location, setLocation] = useState<KeysLocation>({
    filter: "",
    keyKind: null,
    key: null,
    ...start,
  });
  return (
    <KeysView
      connection={connection}
      location={location}
      onNavigate={(next) => {
        setLocation((current) => ({ ...current, ...next }));
      }}
      onConnect={vi.fn()}
      onRefreshConnection={onRefreshConnection}
      onPendingCountChange={onPendingCountChange}
    />
  );
}

function renderKeys(
  handlers: Parameters<typeof mockCommands>[0],
  start: Partial<KeysLocation> = {},
  onPendingCountChange = vi.fn(),
  onRefreshConnection = vi.fn(),
): void {
  mockCommands({ load_keys: () => firstPage, load_key: () => unsupported(), ...handlers });
  render(
    <TooltipProvider>
      <Toaster>
        <Keys
          start={start}
          onPendingCountChange={onPendingCountChange}
          onRefreshConnection={onRefreshConnection}
        />
      </Toaster>
    </TooltipProvider>,
  );
}

describe("KeysView", () => {
  beforeEach(() => {
    // jsdom has none of these: the grid waits for its fonts, the scroll areas need the rest.
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { load: () => Promise.resolve([]) },
    });
    Element.prototype.getAnimations = () => [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows the keys in their groups and reads the one that is picked", async () => {
    const loadKey = vi.fn(() => unsupported());
    renderKeys({ load_key: loadKey });
    const tree = within(await screen.findByRole("tree", { name: "Keys" }));

    fireEvent.click(tree.getByRole("treeitem", { name: /^session/ }));

    const page = within(await screen.findByRole("article", { name: "shop:session" }));
    expect(await page.findByText("TSDB-TYPE")).toBeInTheDocument();
    expect(page.getByText("2.0 KB")).toBeInTheDocument();
    expect(page.getByText("Cannot Show This Type")).toBeInTheDocument();
    expect(tree.getByRole("treeitem", { name: /^cart/ })).toHaveTextContent("2");
    expect(loadKey).toHaveBeenCalledExactlyOnceWith({
      id: "c1",
      key: "shop:session",
      cursor: null,
    });
  });

  it("loads the next page after the keys that are there", async () => {
    const loadKeys = vi
      .fn()
      .mockReturnValueOnce(firstPage)
      .mockReturnValueOnce({ keys: [{ name: "shop:tags", kind: "set" }], cursor: null });
    renderKeys({ load_keys: loadKeys });
    expect(await screen.findByText("First 3 keys")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Load More" }));

    expect(await screen.findByRole("treeitem", { name: /^tags/ })).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { name: /^session/ })).toBeInTheDocument();
    expect(screen.getByText("4 keys")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load More" })).not.toBeInTheDocument();
    expect(loadKeys).toHaveBeenLastCalledWith({
      id: "c1",
      query: { filter: "", kind: null, cursor: "7" },
    });
  });

  it("reloads the keys, the open key and the number of keys at once", async () => {
    const loadKeys = vi.fn(() => firstPage);
    const loadKey = vi.fn(() => unsupported());
    const onRefreshConnection = vi.fn();
    renderKeys(
      { load_keys: loadKeys, load_key: loadKey },
      { key: "shop:session" },
      undefined,
      onRefreshConnection,
    );
    await screen.findByText("Cannot Show This Type");
    await screen.findByRole("tree", { name: "Keys" });

    fireEvent.click(screen.getByRole("button", { name: "Reload All" }));

    await waitFor(() => {
      expect(loadKeys).toHaveBeenCalledTimes(2);
    });
    expect(loadKey).toHaveBeenCalledTimes(2);
    expect(onRefreshConnection).toHaveBeenCalledOnce();
  });

  it("applies the filter on Enter, and clears it", async () => {
    const loadKeys = vi.fn((): KeyPage => ({ keys: [], cursor: null }));
    renderKeys({ load_keys: loadKeys });
    await screen.findByText("No Keys");
    const filter = screen.getByRole("textbox", { name: "Filter keys" });

    fireEvent.change(filter, { target: { value: " cart " } });
    expect(loadKeys).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(filter, { key: "Enter" });

    expect(await screen.findByText("No Matches")).toBeInTheDocument();
    expect(loadKeys).toHaveBeenLastCalledWith({
      id: "c1",
      query: { filter: "cart", kind: null, cursor: null },
    });

    fireEvent.click(screen.getAllByRole("button", { name: "Clear Filter" })[0] ?? filter);
    expect(await screen.findByText("No Keys")).toBeInTheDocument();
    expect(filter).toHaveValue("");
  });

  it("goes on searching when a page has no match", async () => {
    renderKeys({ load_keys: () => ({ keys: [], cursor: "9" }) }, { filter: "rare" });

    expect(await screen.findByText("Nothing Found Yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load More" })).toBeEnabled();
  });

  it("keeps the keys when the next page fails", async () => {
    const loadKeys = vi
      .fn()
      .mockReturnValueOnce(firstPage)
      .mockImplementationOnce(() => {
        throw new Error("the server did not answer in time");
      });
    renderKeys({ load_keys: loadKeys });

    fireEvent.click(await screen.findByRole("button", { name: "Load More" }));

    expect(await screen.findByText("the server did not answer in time")).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { name: /^session/ })).toBeInTheDocument();
  });

  it("counts down and reads the key again when its time is over", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const loadKey = vi
      .fn()
      .mockReturnValueOnce(unsupported({ ttlMs: 65_000 }))
      .mockImplementationOnce(() => {
        throw new Error("there is no key shop:session: it may have expired");
      });
    renderKeys({ load_key: loadKey }, { key: "shop:session" });
    expect(await screen.findByText("1m 5s")).toBeInTheDocument();

    await act(() => vi.advanceTimersByTimeAsync(5_000));
    expect(screen.getByText(/^(1m 0s|59s)$/)).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(61_000));

    await waitFor(() => {
      expect(screen.getByText(/it may have expired/)).toBeInTheDocument();
    });
    expect(loadKey).toHaveBeenCalledTimes(2);
  });

  const tags: KeyValue = {
    kind: "set",
    typeName: "set",
    ttlMs: null,
    sizeBytes: 64,
    content: {
      type: "rows",
      columns: [{ name: "Member", dataType: "string", kind: "text" }],
      rows: [["sale"]],
      total: 1,
      cursor: null,
    },
  };

  it("shows the commands of the edits before it runs them", async () => {
    const changeKey = vi.fn(() => null);
    const commands = vi.fn(() => 'SADD shop:tags ""');
    const onPendingCountChange = vi.fn();
    renderKeys(
      { load_key: () => tags, key_change_commands: commands, change_key: changeKey },
      { key: "shop:tags" },
      onPendingCountChange,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Add Entry" }));
    expect(onPendingCountChange).toHaveBeenLastCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: "Review Changes" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Review Changes" }));
    expect(await dialog.findByText('SADD shop:tags ""')).toBeInTheDocument();
    expect(changeKey).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole("button", { name: "Save Changes" }));

    expect(await screen.findByText("Changes Saved")).toBeInTheDocument();
    const change = {
      kind: "setEntries",
      key: "shop:tags",
      changes: [{ kind: "insert", values: [""] }],
    };
    expect(commands).toHaveBeenCalledWith({ id: "c1", change });
    expect(changeKey).toHaveBeenCalledExactlyOnceWith({
      id: "c1",
      change,
      shown: 'SADD shop:tags ""',
    });
    expect(onPendingCountChange).toHaveBeenLastCalledWith(0);
  });

  it("keeps the edits while the connection is refreshed", async () => {
    mockCommands({ load_keys: () => firstPage, load_key: () => tags });
    const view = (status: Connection["status"]): React.JSX.Element => (
      <TooltipProvider>
        <KeysView
          connection={{ ...connection, status }}
          location={{ filter: "", keyKind: null, key: "shop:tags" }}
          onNavigate={vi.fn()}
          onConnect={vi.fn()}
          onRefreshConnection={vi.fn()}
          onPendingCountChange={vi.fn()}
        />
      </TooltipProvider>
    );
    const { rerender } = render(view("connected"));
    fireEvent.click(await screen.findByRole("button", { name: "Add Entry" }));

    rerender(view("connecting"));
    rerender(view("connected"));

    expect(screen.getByRole("button", { name: "Review Changes" })).toBeEnabled();
  });

  it("keeps the edits and shows the message when a change fails", async () => {
    const onPendingCountChange = vi.fn();
    renderKeys(
      {
        load_key: () => tags,
        key_change_commands: () => "SADD shop:tags x",
        change_key: () => {
          throw new Error("NOPERM no permissions");
        },
      },
      { key: "shop:tags" },
      onPendingCountChange,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Add Entry" }));
    fireEvent.click(screen.getByRole("button", { name: "Review Changes" }));
    await screen.findByText("SADD shop:tags x");

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(await screen.findByText("NOPERM no permissions")).toBeInTheDocument();
    expect(onPendingCountChange).toHaveBeenLastCalledWith(1);
  });

  it("creates a key and opens it", async () => {
    const changeKey = vi.fn(() => null);
    renderKeys({ key_change_commands: () => "HSET shop:new a b", change_key: changeKey });

    fireEvent.click(await screen.findByRole("button", { name: "New Key" }));
    fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "shop:new" } });
    fireEvent.change(screen.getByLabelText("Expires After"), { target: { value: "2" } });
    await screen.findByText("HSET shop:new a b");
    fireEvent.click(screen.getByRole("button", { name: "Create Key" }));

    expect(await screen.findByRole("article", { name: "shop:new" })).toBeInTheDocument();
    expect(changeKey).toHaveBeenCalledWith(
      expect.objectContaining({
        change: {
          kind: "create",
          key: "shop:new",
          keyKind: "string",
          values: [""],
          seconds: 120,
        },
      }),
    );
  });

  it("deletes a key only after the word delete was typed", async () => {
    const changeKey = vi.fn(() => null);
    renderKeys(
      { key_change_commands: () => "UNLINK shop:session", change_key: changeKey },
      { key: "shop:session" },
    );
    const page = within(await screen.findByRole("article", { name: "shop:session" }));

    fireEvent.click(page.getByRole("button", { name: "Key Actions" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Delete Key" }));
    await screen.findByText("UNLINK shop:session");
    const confirm = screen.getByRole("button", { name: "Delete Key" });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: /to continue/ }), {
      target: { value: "delete" },
    });
    fireEvent.click(confirm);

    expect(await screen.findByText("No Key Selected")).toBeInTheDocument();
    expect(changeKey).toHaveBeenCalledOnce();
  });
});
