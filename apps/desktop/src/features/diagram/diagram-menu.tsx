import {
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  FileCodeIcon,
  ImageDownIcon,
  LayoutGridIcon,
  MaximizeIcon,
} from "lucide-react";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
} from "@/components/ui/context-menu.tsx";
import type { DiagramTable } from "@/features/diagram/diagram-model.ts";
import { copyText } from "@/lib/copy-text.ts";

export type DiagramMenuProps = {
  table: DiagramTable | null;
  hasHiddenTables: boolean;
  onOpenTable: (table: DiagramTable) => void;
  onNewQuery: (table: DiagramTable) => void;
  onHideTable: (table: DiagramTable) => void;
  onShowAllTables: () => void;
  onFit: () => void;
  onAutoLayout: () => void;
  onSaveImage: () => void;
};

export function DiagramMenu({
  table,
  hasHiddenTables,
  onOpenTable,
  onNewQuery,
  onHideTable,
  onShowAllTables,
  onFit,
  onAutoLayout,
  onSaveImage,
}: DiagramMenuProps): React.JSX.Element {
  if (table) {
    return (
      <>
        <ContextMenuGroup>
          <ContextMenuLabel className="font-mono text-xs">{table.id}</ContextMenuLabel>
          <ContextMenuItem
            onClick={() => {
              onOpenTable(table);
            }}
          >
            <EyeIcon />
            Open
          </ContextMenuItem>
          <ContextMenuItem
            onClick={() => {
              onNewQuery(table);
            }}
          >
            <FileCodeIcon />
            New Query
          </ContextMenuItem>
          <ContextMenuItem
            onClick={() => {
              void copyText(table.name);
            }}
          >
            <CopyIcon />
            Copy Name
          </ContextMenuItem>
        </ContextMenuGroup>
        <ContextMenuSeparator />
        <ContextMenuGroup>
          <ContextMenuItem
            onClick={() => {
              onHideTable(table);
            }}
          >
            <EyeOffIcon />
            Hide Table
          </ContextMenuItem>
        </ContextMenuGroup>
      </>
    );
  }

  return (
    <ContextMenuGroup>
      <ContextMenuItem onClick={onFit}>
        <MaximizeIcon />
        Fit to Screen
      </ContextMenuItem>
      <ContextMenuItem onClick={onAutoLayout}>
        <LayoutGridIcon />
        Auto Layout
      </ContextMenuItem>
      {hasHiddenTables && (
        <ContextMenuItem onClick={onShowAllTables}>
          <EyeIcon />
          Show All Tables
        </ContextMenuItem>
      )}
      <ContextMenuItem onClick={onSaveImage}>
        <ImageDownIcon />
        Save Image
      </ContextMenuItem>
    </ContextMenuGroup>
  );
}
