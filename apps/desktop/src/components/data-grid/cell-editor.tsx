import {
  GridCellKind,
  type GridCell,
  type ProvideEditorComponent,
} from "@glideapps/glide-data-grid";
import { useContext } from "react";
import { DateCellEditor } from "@/components/data-grid/date-cell-editor.tsx";
import { EditedCellContext } from "@/components/data-grid/edited-cell.ts";
import { OptionsCellEditor } from "@/components/data-grid/options-cell-editor.tsx";

/** What the grid opens over a cell whose column has more to offer than a text field. */
export const CellEditor: ProvideEditorComponent<GridCell> = ({
  value: cell,
  initialValue,
  onChange,
  onFinishedEditing,
}) => {
  const edited = useContext(EditedCellContext);
  if (!edited || cell.kind !== GridCellKind.Text) {
    return null;
  }

  const { column, value } = edited;
  const change = (text: string): void => {
    onChange({ ...cell, data: text });
  };
  const save = (text: string): void => {
    onFinishedEditing({ ...cell, data: text }, [0, 0]);
  };

  const cancel = (): void => {
    onFinishedEditing(undefined, [0, 0]);
  };

  if (column.values) {
    return (
      <OptionsCellEditor
        label={column.title}
        values={column.values}
        value={value}
        nullable={column.nullable === true}
        typed={initialValue}
        onChange={change}
        onSave={save}
        onCancel={cancel}
      />
    );
  }
  return (
    <DateCellEditor
      label={column.title}
      mode={column.calendar ?? "day"}
      text={cell.data}
      nullable={column.nullable === true}
      onChange={change}
      onSave={save}
      onCancel={cancel}
    />
  );
};
