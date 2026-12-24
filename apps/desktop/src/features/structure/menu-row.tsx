import { RowActionsMenu } from "@/components/row-actions-menu.tsx";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu.tsx";
import { TableCell, TableRow } from "@/components/ui/table.tsx";

export type MenuRowProps = {
  name: string;
  menu: React.ReactNode;
  selected?: boolean;
  children: React.ReactNode;
};

/** A table row with the same menu on right-click and behind the three dots of its last cell. */
export function MenuRow({
  name,
  menu,
  selected = false,
  children,
}: MenuRowProps): React.JSX.Element {
  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <TableRow
            data-state={selected ? "selected" : undefined}
            className="group/row data-popup-open:bg-muted/50 data-[state=selected]:bg-primary/10"
          />
        }
      >
        {children}
        <TableCell />
        <TableCell className="w-9">
          <RowActionsMenu label={`Actions for ${name}`}>{menu}</RowActionsMenu>
        </TableCell>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-48">{menu}</ContextMenuContent>
    </ContextMenu>
  );
}
