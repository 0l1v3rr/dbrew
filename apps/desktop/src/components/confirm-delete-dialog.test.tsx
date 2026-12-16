import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog.tsx";

function renderDialog(onConfirm = vi.fn()): void {
  render(
    <ConfirmDeleteDialog
      open
      title="Delete Project"
      description="Shop will be deleted."
      confirmText="Shop"
      actionLabel="Delete Project"
      onOpenChange={vi.fn()}
      onConfirm={onConfirm}
    />,
  );
}

describe("ConfirmDeleteDialog", () => {
  it("keeps the action disabled until the confirm text is typed exactly", () => {
    renderDialog();

    fireEvent.change(screen.getByLabelText(/to continue/), { target: { value: "shop" } });

    expect(screen.getByRole("button", { name: "Delete Project" })).toBeDisabled();
  });

  it("confirms once the confirm text matches", () => {
    const onConfirm = vi.fn();
    renderDialog(onConfirm);

    fireEvent.change(screen.getByLabelText(/to continue/), { target: { value: "Shop" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete Project" }));

    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
