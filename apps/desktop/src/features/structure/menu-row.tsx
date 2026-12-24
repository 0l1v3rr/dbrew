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
  /** The cell before the three dots: the number of the row with its checkbox. */
  lead?: React.ReactNode;
  children: React.ReactNode;
};

/** A table row with the same menu on right-click and behind the three dots at its start. */
export function MenuRow({
  name,
  menu,
  selected = false,
  lead,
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
        {lead}
        <TableCell className="px-1!">
          <RowActionsMenu
            label={`Actions for ${name}`}
            align="start"
            className="flex opacity-100 hover:text-foreground [&_svg]:size-4!"
          >
            {menu}
          </RowActionsMenu>
        </TableCell>
        {children}
        <TableCell />
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-48">{menu}</ContextMenuContent>
    </ContextMenu>
  );
}
