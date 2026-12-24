import { TableHead, TableHeader, TableRow } from "@/components/ui/table.tsx";

export type StructureHeaderProps = {
  children: React.ReactNode;
};

/** The header row of a `StructureTable`, with the head of the free space. */
export function StructureHeader({ children }: StructureHeaderProps): React.JSX.Element {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        {children}
        <TableHead aria-hidden className="w-full" />
      </TableRow>
    </TableHeader>
  );
}
