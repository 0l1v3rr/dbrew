import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  OptionsCellEditor,
  type OptionsCellEditorProps,
} from "@/components/data-grid/options-cell-editor.tsx";

function renderEditor(overrides: Partial<OptionsCellEditorProps> = {}): OptionsCellEditorProps {
  const props: OptionsCellEditorProps = {
    label: "status",
    values: ["pending", "paid", "shipped"],
    value: "pending",
    nullable: false,
    typed: undefined,
    onChange: vi.fn(),
    onSave: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(<OptionsCellEditor {...props} />);
  return props;
}

function optionTexts(): (string | null)[] {
  return screen.getAllByRole("option").map((option) => option.textContent);
}

describe("OptionsCellEditor", () => {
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

  it("saves the value that is picked", () => {
    const props = renderEditor();

    fireEvent.click(screen.getByRole("option", { name: "shipped" }));

    expect(props.onSave).toHaveBeenCalledExactlyOnceWith("shipped");
  });

  it("offers NULL only where the column takes it", () => {
    const props = renderEditor({ nullable: true });

    fireEvent.click(screen.getByRole("option", { name: "NULL" }));

    expect(props.onSave).toHaveBeenCalledExactlyOnceWith("");
  });

  it("has no NULL for a column that is NOT NULL", () => {
    renderEditor();

    expect(optionTexts()).toEqual(["pending", "paid", "shipped"]);
  });

  it("searches with the key that opened it, and keeps the value until one is picked", () => {
    const props = renderEditor({ typed: "s" });

    expect(screen.getByRole("combobox")).toHaveValue("s");
    expect(optionTexts()).toEqual(["shipped"]);
    expect(props.onChange).toHaveBeenCalledExactlyOnceWith("pending");
  });

  it("says what 1 and 0 mean", () => {
    renderEditor({ values: ["1", "0"], value: "1" });

    expect(optionTexts()).toEqual(["1true", "0false"]);
  });

  it("still lists a value the column would not offer", () => {
    renderEditor({ values: ["1", "0"], value: "7" });

    expect(optionTexts()).toEqual(["7", "1true", "0false"]);
  });

  it("closes without a change on Escape", () => {
    const props = renderEditor();

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

    expect(props.onCancel).toHaveBeenCalledOnce();
    expect(props.onSave).not.toHaveBeenCalled();
  });
});
