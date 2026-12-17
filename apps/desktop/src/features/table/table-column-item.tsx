import { RestrictToVerticalAxis } from "@dnd-kit/abstract/modifiers";
import { useSortable } from "@dnd-kit/react/sortable";
import { GripVerticalIcon, PinIcon } from "lucide-react";
import type { TableColumn } from "@/bindings.gen.ts";
import { ForeignKeyIcon } from "@/components/foreign-key-icon.tsx";
import { PrimaryKeyIcon } from "@/components/primary-key-icon.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Toggle } from "@/components/ui/toggle.tsx";
import type { ColumnSetting } from "@/features/table/table-columns.ts";
import { cn } from "@/lib/utils.ts";

export type TableColumnItemProps = {
  setting: ColumnSetting;
  index: number;
  column: TableColumn | undefined;
  onChange: (setting: ColumnSetting) => void;
};

export function TableColumnItem({
  setting,
  index,
  column,
  onChange,
}: TableColumnItemProps): React.JSX.Element {
  const { ref, handleRef, isDragging } = useSortable({
    id: setting.id,
    index,
    modifiers: [RestrictToVerticalAxis],
  });
  const checkboxId = `table-column-${setting.id}`;

  return (
    <li
      ref={ref}
      className={cn(
        "flex items-center gap-2 overflow-hidden rounded-md py-0.5 pr-1 pl-0.5 hover:bg-muted/60",
        isDragging && "opacity-40",
      )}
    >
      <button
        ref={handleRef}
        type="button"
        aria-label={`Move ${setting.id}`}
        className="flex h-6 w-4 cursor-grab items-center justify-center rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <GripVerticalIcon className="size-3.5" />
      </button>
      <Checkbox
        id={checkboxId}
        checked={setting.visible}
        onCheckedChange={(visible) => {
          onChange({ ...setting, visible });
        }}
      />
      <label
        htmlFor={checkboxId}
        className="flex min-w-0 flex-1 items-center gap-1.5 font-mono text-xs"
      >
        <span className="truncate">{setting.id}</span>
        {column?.primaryKey && (
          <PrimaryKeyIcon className="size-3 shrink-0" aria-label="Primary key" />
        )}
        {column?.foreignKey && (
          <ForeignKeyIcon className="size-3 shrink-0" aria-label="Foreign key" />
        )}
      </label>
      <span className="max-w-24 truncate text-xs text-muted-foreground">{column?.dataType}</span>
      <Toggle
        size="sm"
        className="size-6 min-w-6 p-0 text-muted-foreground aria-pressed:text-primary"
        aria-label={`Pin ${setting.id}`}
        pressed={setting.pinned}
        onPressedChange={(pinned) => {
          onChange({ ...setting, pinned });
        }}
      >
        <PinIcon className="size-3.5" />
      </Toggle>
    </li>
  );
}
