import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  UnfilteredWritesDialog,
  type UnfilteredWritesDialogProps,
} from "@/features/query/unfiltered-writes-dialog.tsx";

function renderDialog(overrides: Partial<UnfilteredWritesDialogProps> = {}) {
  const props: UnfilteredWritesDialogProps = {
    statements: ["DELETE FROM orders"],
    production: false,
    onRun: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(<UnfilteredWritesDialog {...props} />);
  return props;
}

describe("UnfilteredWritesDialog", () => {
  it("shows the statement and runs it on Run Anyway", () => {
    const props = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Run Anyway" }));

    expect(screen.getByText(/DELETE FROM orders/)).toBeInTheDocument();
    expect(props.onRun).toHaveBeenCalledOnce();
    expect(props.onCancel).not.toHaveBeenCalled();
  });

  it("runs nothing on Cancel", () => {
    const props = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(props.onCancel).toHaveBeenCalledOnce();
    expect(props.onRun).not.toHaveBeenCalled();
  });

  it("says so on a production connection", () => {
    renderDialog({ production: true });

    expect(screen.getByText(/This is a production connection/)).toBeInTheDocument();
  });

  it("stays closed while there is nothing to ask", () => {
    renderDialog({ statements: null });

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
