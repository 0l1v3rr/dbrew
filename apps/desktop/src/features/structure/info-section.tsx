import { useEffect, useEffectEvent } from "react";
import { TableBody, TableCell, TableHead, TableRow } from "@/components/ui/table.tsx";
import type { RelationSummary } from "@/features/structure/api.ts";
import { RowCount } from "@/features/structure/row-count.tsx";
import { StructureHeader } from "@/features/structure/structure-header.tsx";
import { formatBytes, totalBytes } from "@/features/structure/structure-model.ts";
import { StructureTable } from "@/features/structure/structure-table.tsx";
import type { RowCounts } from "@/features/table/use-row-counts.ts";

export type InfoSectionProps = {
  relation: RelationSummary;
  counts: RowCounts;
};

function facts(relation: RelationSummary): [label: string, value: string][] {
  const sizes: [string, number | null][] = [
    ["Data Size", relation.dataBytes],
    ["Index Size", relation.indexBytes],
    ["Total Size", totalBytes(relation)],
  ];
  const found: [string, string][] = [];
  for (const [label, bytes] of sizes) {
    if (bytes !== null) {
      found.push([label, formatBytes(bytes)]);
    }
  }
  for (const property of relation.properties) {
    found.push([property.label, property.value]);
  }
  if (relation.comment !== null) {
    found.push(["Comment", relation.comment]);
  }
  return found;
}

/** What is known about a relation. Its rows are counted exactly as soon as it is shown. */
export function InfoSection({ relation, counts }: InfoSectionProps): React.JSX.Element {
  const count = counts.get(relation.id);
  const countRows = useEffectEvent(() => {
    if (count === undefined) {
      counts.start(relation.id);
    }
  });

  useEffect(() => {
    countRows();
  }, [relation.id, counts.cleared]);

  return (
    <StructureTable aria-label="Information">
      <StructureHeader>
        <TableHead>Property</TableHead>
        <TableHead>Value</TableHead>
      </StructureHeader>
      <TableBody>
        <TableRow>
          <TableCell className="pr-10 font-sans text-muted-foreground">Rows</TableCell>
          <TableCell>
            {count && "rows" in count ? (
              count.rows.toLocaleString("en-US")
            ) : (
              <RowCount relation={relation} counts={counts} />
            )}
          </TableCell>
          <TableCell />
        </TableRow>
        {facts(relation).map(([label, value]) => (
          <TableRow key={label}>
            <TableCell className="pr-10 font-sans text-muted-foreground">{label}</TableCell>
            <TableCell>
              <div className="w-max max-w-2xl whitespace-normal">{value}</div>
            </TableCell>
            <TableCell />
          </TableRow>
        ))}
      </TableBody>
    </StructureTable>
  );
}
