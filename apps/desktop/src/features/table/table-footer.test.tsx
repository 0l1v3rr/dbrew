import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TableFooter, type TableFooterProps } from "@/features/table/table-footer.tsx";

function renderFooter(overrides: Partial<TableFooterProps> = {}): TableFooterProps {
  const props: TableFooterProps = {
    loading: false,
    saving: false,
    pendingCount: 0,
    selectedCount: 0,
    stats: null,
    readOnly: null,
    production: false,
    rows: "1-500 of ~1,234",
    counting: false,
    countable: true,
    milliseconds: 12,
    limit: 500,
    refreshSeconds: 0,
    hasPrevious: false,
    hasNext: true,
    onReload: vi.fn(),
    onCountRows: vi.fn(),
    onStopCounting: vi.fn(),
    onSave: vi.fn(),
    onReview: vi.fn(),
    onCancel: vi.fn(),
    onAddRow: vi.fn(),
    onDuplicate: vi.fn(),
    onDelete: vi.fn(),
    onRefreshSecondsChange: vi.fn(),
    onLimitChange: vi.fn(),
    onPrevious: vi.fn(),
    onNext: vi.fn(),
    ...overrides,
  };
  render(<TableFooter {...props} />);
  return props;
}

describe("TableFooter", () => {
  it("disables Save and Cancel without pending changes", () => {
    renderFooter();

    expect(screen.getByRole("button", { name: "Save Changes" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel Changes" })).toBeDisabled();
  });

  it("shows the pending count and saves", () => {
    const props = renderFooter({ pendingCount: 3 });

    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(screen.getByText("3")).toBeInTheDocument();
    expect(props.onSave).toHaveBeenCalledOnce();
  });

  it("offers the SQL of the pending changes next to Save", () => {
    const props = renderFooter({ pendingCount: 1 });

    fireEvent.click(screen.getByRole("button", { name: "Review SQL" }));

    expect(props.onReview).toHaveBeenCalledOnce();
  });

  it("has no Review SQL on production, where Save shows the SQL", () => {
    renderFooter({ pendingCount: 1, production: true });

    expect(screen.queryByRole("button", { name: "Review SQL" })).not.toBeInTheDocument();
  });

  it("disables Duplicate and Delete without selected rows", () => {
    renderFooter();

    expect(screen.getByRole("button", { name: "Duplicate Rows" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete Rows" })).toBeDisabled();
  });

  it("names the selected rows in Duplicate and Delete", () => {
    const props = renderFooter({ selectedCount: 2 });

    fireEvent.click(screen.getByRole("button", { name: "Delete 2 Rows" }));

    expect(screen.getByRole("button", { name: "Duplicate 2 Rows" })).toBeEnabled();
    expect(props.onDelete).toHaveBeenCalledOnce();
  });

  it("disables every edit action for a read-only table", () => {
    renderFooter({ readOnly: "noPermission", selectedCount: 1, pendingCount: 0 });

    expect(screen.getByRole("button", { name: "Add Row" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Duplicate Rows" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete Rows" })).toBeDisabled();
    expect(screen.getByText("Read-Only")).toBeInTheDocument();
  });

  it("marks a production connection", () => {
    renderFooter({ production: true });

    expect(screen.getByText("Production")).toBeInTheDocument();
  });

  it("shows Count, Sum and Average of the selected cells", () => {
    renderFooter({ stats: { count: 3, sum: "0.3", average: "0.15" } });

    expect(screen.getByText("Count")).toBeInTheDocument();
    expect(screen.getByText("0.3")).toBeInTheDocument();
    expect(screen.getByText("0.15")).toBeInTheDocument();
  });

  it("shows only Count without numbers", () => {
    renderFooter({ stats: { count: 2, sum: null, average: null } });

    expect(screen.getByText("Count")).toBeInTheDocument();
    expect(screen.queryByText("Sum")).not.toBeInTheDocument();
    expect(screen.queryByText("Average")).not.toBeInTheDocument();
  });

  it("shows no stats without a selection", () => {
    renderFooter();

    expect(screen.queryByText("Count")).not.toBeInTheDocument();
  });

  it("counts the rows when their number is clicked, and stops while it counts", () => {
    const waiting = renderFooter();
    fireEvent.click(screen.getByRole("button", { name: "Count Rows" }));
    cleanup();
    const counting = renderFooter({ counting: true });
    fireEvent.click(screen.getByRole("button", { name: "Stop Counting" }));

    expect(waiting.onCountRows).toHaveBeenCalledTimes(1);
    expect(counting.onStopCounting).toHaveBeenCalledTimes(1);
  });

  it("offers no count when the page shows every row", () => {
    renderFooter({ rows: "42 rows", countable: false });

    expect(screen.queryByRole("button", { name: "Count Rows" })).not.toBeInTheDocument();
  });

  it("pages only where there are rows", () => {
    const props = renderFooter();

    fireEvent.click(screen.getByRole("button", { name: "Next Rows" }));

    expect(screen.getByRole("button", { name: "Previous Rows" })).toBeDisabled();
    expect(props.onNext).toHaveBeenCalledOnce();
  });

  it("sets the auto-refresh interval of the tab", () => {
    const props = renderFooter();

    fireEvent.click(screen.getByRole("combobox", { name: "Auto-refresh" }));
    fireEvent.keyDown(screen.getByRole("option", { name: "Every 10s" }), { key: "Enter" });

    expect(props.onRefreshSecondsChange).toHaveBeenCalledWith(10);
  });

  it("shows the interval while auto-refresh is on", () => {
    renderFooter({ refreshSeconds: 30 });

    expect(screen.getByRole("combobox", { name: "Auto-refresh" })).toHaveTextContent("Every 30s");
  });
});
