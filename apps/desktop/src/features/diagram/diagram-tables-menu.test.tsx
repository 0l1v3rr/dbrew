import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import type { DiagramTable } from "@/features/diagram/diagram-model.ts";
import { DiagramTablesMenu } from "@/features/diagram/diagram-tables-menu.tsx";

const tables: DiagramTable[] = ["customers", "orders", "products"].map((name) => ({
  id: `public.${name}`,
  name,
  schema: null,
  rows: null,
  columns: [],
}));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  Element.prototype.scrollIntoView = vi.fn();
});

async function openMenu(hiddenTables: string[] = []): Promise<(hidden: string[]) => void> {
  const onChange = vi.fn<(hidden: string[]) => void>();
  render(
    <TooltipProvider>
      <DiagramTablesMenu tables={tables} hiddenTables={hiddenTables} onChange={onChange} />
    </TooltipProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /^Tables/ }));
  await screen.findByRole("option", { name: "orders" });
  return onChange;
}

describe("DiagramTablesMenu", () => {
  it("hides a table that is shown", async () => {
    const onChange = await openMenu();

    fireEvent.click(screen.getByRole("option", { name: "orders" }));

    expect(onChange).toHaveBeenCalledWith(["public.orders"]);
  });

  it("shows a hidden table again", async () => {
    const onChange = await openMenu(["public.orders", "public.products"]);

    fireEvent.click(screen.getByRole("option", { name: "orders" }));

    expect(onChange).toHaveBeenCalledWith(["public.products"]);
  });

  it("says how many tables are hidden", async () => {
    await openMenu(["public.orders"]);

    expect(screen.getByRole("button", { name: "Tables (1 hidden)" })).toBeInTheDocument();
  });

  it("lists only the tables that match its search", async () => {
    await openMenu();

    fireEvent.change(screen.getByLabelText("Search tables"), { target: { value: "prod" } });

    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["products"]);
  });

  it("hides and shows all tables", async () => {
    const onChange = await openMenu(["public.orders"]);

    fireEvent.click(screen.getByRole("button", { name: "Hide All" }));
    fireEvent.click(screen.getByRole("button", { name: "Show All" }));

    expect(onChange).toHaveBeenNthCalledWith(1, [
      "public.customers",
      "public.orders",
      "public.products",
    ]);
    expect(onChange).toHaveBeenNthCalledWith(2, []);
  });
});
