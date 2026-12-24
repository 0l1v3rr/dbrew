import { Badge } from "@/components/ui/badge.tsx";
import { TableBody, TableCell, TableHead, TableRow } from "@/components/ui/table.tsx";
import type { EnumType } from "@/features/structure/api.ts";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { StructureLink } from "@/features/structure/structure-link.tsx";
import { StructureTable } from "@/features/structure/structure-table.tsx";

export type TypesSectionProps = {
  enums: readonly EnumType[];
  onOpenTable: (tableId: string) => void;
};

export function TypesSection({ enums, onOpenTable }: TypesSectionProps): React.JSX.Element {
  const comments = enums.some((entry) => entry.comment !== null);

  return (
    <StructureTable aria-label="Types" className="[&_td]:py-1.5 [&_td]:align-top">
      <StructureHeader>
        <TableHead>Name</TableHead>
        <TableHead>Values</TableHead>
        <TableHead>Used By</TableHead>
        {comments && <TableHead>Comment</TableHead>}
      </StructureHeader>
      <TableBody>
        {enums.map((entry) => (
          <TableRow key={entry.name}>
            <TableCell className="pr-6 text-syntax-type">{entry.name}</TableCell>
            <TableCell className="max-w-xl whitespace-normal">
              <ul className="flex w-max max-w-xl flex-wrap gap-1">
                {entry.values.map((value) => (
                  <li key={value}>
                    <Badge className="bg-syntax-string/10 font-mono font-normal text-syntax-string">
                      {value}
                    </Badge>
                  </li>
                ))}
              </ul>
            </TableCell>
            <TableCell>
              {entry.usedBy.length === 0 ? (
                <span className="font-sans text-muted-foreground">Nothing</span>
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {entry.usedBy.map((use) => (
                    <li key={`${use.table}.${use.column}`}>
                      <StructureLink
                        onClick={() => {
                          onOpenTable(use.table);
                        }}
                      >
                        {use.tableName}
                        <span className="text-muted-foreground">.{use.column}</span>
                      </StructureLink>
                    </li>
                  ))}
                </ul>
              )}
            </TableCell>
            {comments && (
              <TableCell className="max-w-md font-sans whitespace-normal text-muted-foreground">
                {entry.comment}
              </TableCell>
            )}
            <TableCell />
          </TableRow>
        ))}
      </TableBody>
    </StructureTable>
  );
}
