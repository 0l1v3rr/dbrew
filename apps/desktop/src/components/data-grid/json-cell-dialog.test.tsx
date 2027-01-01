import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { JsonCellDialog } from "@/components/data-grid/json-cell-dialog.tsx";
import type { CodeViewerProps } from "@/components/sql-editor/code-viewer.tsx";

vi.mock("@/components/sql-editor/code-viewer.tsx", () => ({
  CodeViewer: ({ value, onChange, "aria-label": label }: CodeViewerProps) => (
    <textarea
      aria-label={label}
      value={value}
      readOnly={onChange === undefined}
      onChange={(event) => {
        onChange?.(event.target.value);
      }}
    />
  ),
}));

const column = { id: "metadata", title: "metadata", type: "json", nullable: true } as const;

describe("JsonCellDialog", () => {
  it("shows the document formatted and applies the edit in one line", async () => {
    const onApply = vi.fn();
    render(
      <JsonCellDialog column={column} value={'{"a": 1}'} onApply={onApply} onClose={vi.fn()} />,
    );
    const editor = await screen.findByRole("textbox", { name: "metadata" });
    expect(editor).toHaveValue('{\n  "a": 1\n}');

    fireEvent.change(editor, { target: { value: '{\n  "a": 2\n}' } });
    fireEvent.click(screen.getByRole("button", { name: /Apply/ }));

    expect(onApply).toHaveBeenCalledExactlyOnceWith('{"a":2}');
  });

  it("does not apply what is not JSON", async () => {
    const onApply = vi.fn();
    render(
      <JsonCellDialog column={column} value={'{"a": 1}'} onApply={onApply} onClose={vi.fn()} />,
    );
    const editor = await screen.findByRole("textbox", { name: "metadata" });

    fireEvent.change(editor, { target: { value: '{"a": ' } });
    fireEvent.keyDown(editor, { key: "Enter", ctrlKey: true });

    expect(screen.getByRole("alert")).toHaveTextContent("This is not valid JSON.");
    expect(screen.getByRole("button", { name: /Apply/ })).toBeDisabled();
    expect(onApply).not.toHaveBeenCalled();
  });

  it("sets NULL", () => {
    const onApply = vi.fn();
    render(
      <JsonCellDialog column={column} value={'{"a": 1}'} onApply={onApply} onClose={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Set NULL" }));

    expect(onApply).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("only shows the document where the cell cannot be edited", async () => {
    render(<JsonCellDialog column={column} value={'{"a": 1}'} onClose={vi.fn()} />);

    expect(await screen.findByRole("textbox", { name: "metadata" })).toHaveAttribute("readonly");
    expect(screen.queryByRole("button", { name: /Apply/ })).not.toBeInTheDocument();
  });
});
