import { TableBody, TableCell, TableHead, TableRow } from "@/components/ui/table.tsx";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { StructureTable } from "@/features/structure/structure-table.tsx";
import type { DatabaseUser } from "@/features/users/api.ts";
import { userFacts } from "@/features/users/user-facts.ts";

export type UserSettingsSectionProps = {
  user: DatabaseUser;
};

export function UserSettingsSection({ user }: UserSettingsSectionProps): React.JSX.Element {
  return (
    <StructureTable aria-label="Settings">
      <StructureHeader>
        <TableHead>Property</TableHead>
        <TableHead>Value</TableHead>
      </StructureHeader>
      <TableBody>
        {userFacts(user).map(([label, value]) => (
          <TableRow key={label}>
            <TableCell className="pr-10 font-sans text-muted-foreground">{label}</TableCell>
            <TableCell>{value}</TableCell>
            <TableCell />
          </TableRow>
        ))}
      </TableBody>
    </StructureTable>
  );
}
