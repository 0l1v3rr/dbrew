import { move } from "@dnd-kit/helpers";
import { DragDropProvider } from "@dnd-kit/react";
import { Columns3Icon } from "lucide-react";
import { useState } from "react";
import type { TableColumn } from "@/bindings.gen.ts";
import { TooltipIconButton } from "@/components/tooltip-icon-button.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover.tsx";
import { ScrollArea } from "@/components/ui/scroll-area.tsx";
import { TableColumnItem } from "@/features/table/table-column-item.tsx";
import {
  defaultColumnSettings,
  pinnedFirst,
  type ColumnSetting,
} from "@/features/table/table-columns.ts";

export type TableColumnsMenuProps = {
  columns: readonly TableColumn[];
  settings: readonly ColumnSetting[];
  disabled?: boolean;
  onApply: (settings: ColumnSetting[]) => void;
};

export function TableColumnsMenu({
  columns,
  settings,
  disabled = false,
  onApply,
}: TableColumnsMenuProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ColumnSetting[]>([]);
  const hidden = settings.filter((setting) => !setting.visible).length;
  const noneVisible = draft.every((setting) => !setting.visible);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft(pinnedFirst(settings));
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <TooltipIconButton
            label={hidden > 0 ? `Columns (${String(hidden)} hidden)` : "Columns"}
            size="icon-xs"
            variant={hidden > 0 ? "secondary" : "ghost"}
            disabled={disabled}
          />
        }
      >
        <Columns3Icon />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-3 p-3">
        <PopoverHeader>
          <PopoverTitle>Columns</PopoverTitle>
          <PopoverDescription className="text-xs">
            Drag to reorder, untick to hide, pin to keep a column on the left.
          </PopoverDescription>
        </PopoverHeader>
        <ScrollArea className="-mx-1 [&>[data-slot=scroll-area-viewport]]:max-h-[min(18rem,calc(var(--available-height)-8.5rem))]">
          <DragDropProvider
            onDragEnd={(event) => {
              setDraft((current) => move(current, event));
            }}
          >
            <ul className="flex flex-col px-1">
              {draft.map((setting, index) => (
                <TableColumnItem
                  key={setting.id}
                  setting={setting}
                  index={index}
                  column={columns.find((column) => column.name === setting.id)}
                  onChange={(next) => {
                    setDraft((current) =>
                      pinnedFirst(current.map((entry) => (entry.id === next.id ? next : entry))),
                    );
                  }}
                />
              ))}
            </ul>
          </DragDropProvider>
        </ScrollArea>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDraft(pinnedFirst(defaultColumnSettings(columns)));
            }}
          >
            Reset
          </Button>
          <Button
            size="sm"
            className="ml-auto"
            disabled={noneVisible}
            onClick={() => {
              onApply(draft);
              setOpen(false);
            }}
          >
            Apply
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
