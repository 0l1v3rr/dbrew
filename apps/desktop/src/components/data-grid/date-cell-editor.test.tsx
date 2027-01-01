import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  DateCellEditor,
  type DateCellEditorProps,
} from "@/components/data-grid/date-cell-editor.tsx";

function renderEditor(overrides: Partial<DateCellEditorProps> = {}): DateCellEditorProps {
  const props: DateCellEditorProps = {
    label: "created_at",
    mode: "day",
    text: "2027-01-15",
    nullable: false,
    onChange: vi.fn(),
    onSave: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(<DateCellEditor {...props} />);
  return props;
}

describe("DateCellEditor", () => {
  it("saves the day that is picked", () => {
    const props = renderEditor();

    fireEvent.click(screen.getByRole("button", { name: /January 20th, 2027/ }));

    expect(props.onSave).toHaveBeenCalledExactlyOnceWith("2027-01-20");
  });

  it("changes the day of a time and waits for Enter", () => {
    const props = renderEditor({ mode: "dayTime", text: "2027-01-15 10:20:30.5+00" });

    fireEvent.click(screen.getByRole("button", { name: /January 20th, 2027/ }));

    expect(props.onChange).toHaveBeenCalledExactlyOnceWith("2027-01-20 10:20:30.5+00");
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it("takes any text", () => {
    const props = renderEditor();

    fireEvent.change(screen.getByRole("textbox", { name: "created_at" }), {
      target: { value: "infinity" },
    });

    expect(props.onChange).toHaveBeenCalledExactlyOnceWith("infinity");
  });

  it("sets NULL where the column takes it", () => {
    const props = renderEditor({ nullable: true });

    fireEvent.click(screen.getByRole("button", { name: "Set NULL" }));

    expect(props.onSave).toHaveBeenCalledExactlyOnceWith("");
  });

  it("closes without a change on Escape", () => {
    const props = renderEditor();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

    expect(props.onCancel).toHaveBeenCalledOnce();
    expect(props.onSave).not.toHaveBeenCalled();
  });

  it("moves through the days with the arrow keys", () => {
    const props = renderEditor();

    fireEvent.keyDown(screen.getByRole("textbox", { name: "created_at" }), { key: "ArrowDown" });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "ArrowRight" });

    expect(document.activeElement).toHaveAccessibleName(/January 16th, 2027/);
    fireEvent.click(document.activeElement ?? document.body);
    expect(props.onSave).toHaveBeenCalledExactlyOnceWith("2027-01-16");
  });
});
