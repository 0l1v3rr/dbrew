import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandPalette } from "@/features/command-palette/command-palette.tsx";

function renderTables(count: number): void {
  const items = Array.from({ length: count }, (_, index) => ({
    id: String(index),
    label: `table_${String(index)}`,
    icon: null,
    onSelect: vi.fn(),
  }));
  render(<CommandPalette open groups={[{ heading: "Tables", items }]} onOpenChange={vi.fn()} />);
}

describe("CommandPalette", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("says how many more there are, and finds them", () => {
    renderTables(20);
    expect(screen.getAllByRole("option")).toHaveLength(6);
    expect(screen.getByText("14 more. Type to find them.")).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "table_19" } });

    expect(screen.getByRole("option", { name: "table_19" })).toBeInTheDocument();
    expect(screen.queryByText(/more\./)).not.toBeInTheDocument();
  });

  it("asks to keep typing when there are still too many", () => {
    renderTables(40);

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "table" } });

    expect(screen.getByText("10 more. Keep typing to find them.")).toBeInTheDocument();
  });

  it("says nothing when it shows them all", () => {
    renderTables(6);

    expect(screen.queryByText(/more\./)).not.toBeInTheDocument();
  });

  it("keeps a group that repeats another one back until something is typed", () => {
    const item = { id: "orders", label: "orders", icon: null, onSelect: vi.fn() };
    render(
      <CommandPalette
        open
        groups={[{ heading: "Structure", typedOnly: true, items: [item] }]}
        onOpenChange={vi.fn()}
      />,
    );
    expect(screen.queryByText("Structure")).not.toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "ord" } });

    expect(screen.getByText("Structure")).toBeInTheDocument();
  });
});
