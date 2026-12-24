import {
  CopyIcon,
  EraserIcon,
  EyeIcon,
  FileCodeIcon,
  TablePropertiesIcon,
  Trash2Icon,
} from "lucide-react";
import {
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
} from "@/components/ui/context-menu.tsx";
import type { RelationSummary } from "@/features/structure/api.ts";
import { copyText } from "@/lib/copy-text.ts";

export type RelationMenuItemsProps = {
  relation: RelationSummary;
  onOpenStructure: (relation: RelationSummary) => void;
  onOpenData: (relation: RelationSummary) => void;
  onNewQuery: (relation: RelationSummary) => void;
  onTruncate: (relation: RelationSummary) => void;
  onDrop: (relation: RelationSummary) => void;
};

export function RelationMenuItems({
  relation,
  onOpenStructure,
  onOpenData,
  onNewQuery,
  onTruncate,
  onDrop,
}: RelationMenuItemsProps): React.JSX.Element {
  const isTable = relation.kind === "table";

  return (
    <>
      <ContextMenuGroup>
        <ContextMenuItem
          onClick={() => {
            onOpenStructure(relation);
          }}
        >
          <TablePropertiesIcon />
          Structure
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            onOpenData(relation);
          }}
        >
          <EyeIcon />
          Open
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            onNewQuery(relation);
          }}
        >
          <FileCodeIcon />
          New Query
        </ContextMenuItem>
        <ContextMenuItem
          onClick={() => {
            void copyText(relation.name);
          }}
        >
          <CopyIcon />
          Copy Name
        </ContextMenuItem>
      </ContextMenuGroup>
      <ContextMenuSeparator />
      <ContextMenuGroup>
        {isTable && (
          <ContextMenuItem
            variant="destructive"
            disabled={!relation.canTruncate}
            onClick={() => {
              onTruncate(relation);
            }}
          >
            <EraserIcon />
            Truncate Table
          </ContextMenuItem>
        )}
        <ContextMenuItem
          variant="destructive"
          disabled={!relation.canDrop}
          onClick={() => {
            onDrop(relation);
          }}
        >
          <Trash2Icon />
          {isTable ? "Drop Table" : "Drop View"}
        </ContextMenuItem>
      </ContextMenuGroup>
    </>
  );
}
