import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip.tsx";
import { DiagramToolbar, type DiagramToolbarProps } from "@/features/diagram/diagram-toolbar.tsx";

function renderToolbar(overrides: Partial<DiagramToolbarProps> = {}): DiagramToolbarProps {
  const props: DiagramToolbarProps = {
    search: "",
    keysOnly: false,
    zoom: 0.874,
    disabled: false,
    saving: false,
    onSearchChange: vi.fn(),
    onKeysOnlyChange: vi.fn(),
    onZoom: vi.fn(),
    onZoomReset: vi.fn(),
    onFit: vi.fn(),
    onAutoLayout: vi.fn(),
    onSaveImage: vi.fn(),
    children: null,
    ...overrides,
  };
  render(
    <TooltipProvider>
      <DiagramToolbar {...props} />
    </TooltipProvider>,
  );
  return props;
}

describe("DiagramToolbar", () => {
  it("shows all fields by default and switches to keys only", () => {
    const props = renderToolbar();

    fireEvent.click(screen.getByRole("button", { name: "Keys Only" }));

    expect(screen.getByRole("button", { name: "All Fields" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(props.onKeysOnlyChange).toHaveBeenCalledWith(true);
  });

  it("keeps the mode when the chosen one is clicked again", () => {
    const props = renderToolbar({ keysOnly: true });

    fireEvent.click(screen.getByRole("button", { name: "Keys Only" }));

    expect(props.onKeysOnlyChange).not.toHaveBeenCalled();
  });

  it("searches the diagram as the user types", () => {
    const props = renderToolbar();

    fireEvent.change(screen.getByLabelText("Search diagram"), { target: { value: "order" } });

    expect(props.onSearchChange).toHaveBeenCalledWith("order");
  });

  it("shows the zoom and resets it to 100%", () => {
    const props = renderToolbar();

    fireEvent.click(screen.getByRole("button", { name: "87%" }));

    expect(props.onZoomReset).toHaveBeenCalledOnce();
  });

  it.each([
    ["Zoom In", "onZoom"],
    ["Zoom Out", "onZoom"],
    ["Fit to Screen", "onFit"],
    ["Auto Layout", "onAutoLayout"],
    ["Save Image", "onSaveImage"],
  ] as const)("runs %s", (label, handler) => {
    const props = renderToolbar();

    fireEvent.click(screen.getByRole("button", { name: label }));

    expect(props[handler]).toHaveBeenCalledOnce();
  });

  it("disables the canvas actions without tables", () => {
    renderToolbar({ disabled: true });

    expect(screen.getByRole("button", { name: "Fit to Screen" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save Image" })).toBeDisabled();
  });
});
