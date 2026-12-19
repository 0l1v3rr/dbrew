import { ArrowRightIcon } from "lucide-react";
import type { ForeignKey } from "@/bindings.gen.ts";
import { relationType } from "@/features/diagram/diagram-model.ts";

export type DiagramRelationProps = {
  relation: ForeignKey;
  tableName: (id: string) => string;
};

export function DiagramRelation({ relation, tableName }: DiagramRelationProps): React.JSX.Element {
  return (
    <li className="flex flex-col gap-0.5">
      <span className="flex flex-wrap items-center gap-1 font-mono text-xs">
        {tableName(relation.table)}.{relation.columns.join(", ")}
        <ArrowRightIcon className="size-3 text-muted-foreground" aria-label="references" />
        {tableName(relation.references)}.{relation.referencedColumns.join(", ")}
      </span>
      <span className="text-xs text-muted-foreground">{relationType(relation)}</span>
    </li>
  );
}
