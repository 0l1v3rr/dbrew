import { TableCell } from "@/components/ui/table.tsx";

export type PermissionNameCellProps = {
  icon: React.ReactNode;
  name: string;
  detail: string | null;
};

/**
 * What a row of the permission grid is about. It stays while the permissions scroll sideways, so it
 * is opaque and tints itself with the hovered `group/row`.
 */
export function PermissionNameCell({
  icon,
  name,
  detail,
}: PermissionNameCellProps): React.JSX.Element {
  return (
    <TableCell className="sticky left-0 z-5 bg-background after:absolute after:inset-0 after:-z-1 group-hover/row:after:bg-muted/50">
      <span className="flex items-center gap-2 pr-4 [&>svg]:size-3.5 [&>svg]:shrink-0 [&>svg]:text-muted-foreground">
        {icon}
        <span className="truncate">{name}</span>
        {detail !== null && (
          <span className="font-sans text-xs text-muted-foreground">{detail}</span>
        )}
      </span>
    </TableCell>
  );
}
