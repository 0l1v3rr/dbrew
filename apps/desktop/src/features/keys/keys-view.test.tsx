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

function Keys({ start }: { start: Partial<KeysLocation> }): React.JSX.Element {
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
    />
  );
}

function renderKeys(
  handlers: Parameters<typeof mockCommands>[0],
  start: Partial<KeysLocation> = {},
): void {
  mockCommands({ load_keys: () => firstPage, load_key: () => unsupported(), ...handlers });
  render(
    <TooltipProvider>
      <Toaster>
        <Keys start={start} />
      </Toaster>
    </TooltipProvider>,
  );
}

describe("KeysView", () => {
  beforeEach(() => {
    // jsdom has neither, and the scroll areas need both.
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
});
