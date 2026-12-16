import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DeleteProjectDialog } from "@/features/connections/delete-project-dialog.tsx";

const project = { id: "shop", name: "Shop", url: null, icon: null };

describe("DeleteProjectDialog", () => {
  it("deletes the project with its connections when the box is ticked", () => {
    const onConfirm = vi.fn();
    render(
      <DeleteProjectDialog
        project={project}
        connectionCount={4}
        onCancel={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: "Also delete its 4 connections" }));
    fireEvent.change(screen.getByLabelText(/to continue/), { target: { value: "Shop" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete Project" }));

    expect(onConfirm).toHaveBeenCalledWith(project, true);
  });
});
