import { ForeignKeyIcon } from "@/components/foreign-key-icon.tsx";
import { PrimaryKeyIcon } from "@/components/primary-key-icon.tsx";
import { Badge } from "@/components/ui/badge.tsx";
import { type ColumnBadge, columnBadges } from "@/features/diagram/diagram-model.ts";
import { DiagramRelation } from "@/features/diagram/diagram-relation.tsx";
import {
  HEADER_HEIGHT,
  type Hover,
  ROW_HEIGHT,
  type Scene,
  touches,
} from "@/features/diagram/diagram-scene.ts";
import type { Size, Viewport } from "@/features/diagram/viewport.ts";

export type DiagramTooltipProps = {
  scene: Scene;
  hover: Hover;
  view: Viewport;
  size: Size;
};

const badgeLabels: Record<ColumnBadge, string> = {
  PK: "Primary Key",
  FK: "Foreign Key",
  UK: "Unique",
  IX: "Indexed",
};

const WIDTH = 288;
const GAP = 10;
const MAX_RELATIONS = 6;

export function DiagramTooltip({
  scene,
  hover,
  view,
  size,
}: DiagramTooltipProps): React.JSX.Element | null {
  const target = hover.kind === "table" ? hover : null;
  const table = target && scene.tables.find((entry) => entry.table.id === target.tableId);
  const index = table?.table.columns.findIndex((entry) => entry.name === target?.column) ?? -1;
  const column = table?.table.columns[index];
  const badges = column ? columnBadges(column) : [];
  const relations = scene.edges.filter((edge) => touches(edge, hover)).map((edge) => edge.key);
  const row =
    table && column
      ? { x: table.x, y: table.y + HEADER_HEIGHT + index * ROW_HEIGHT, width: table.width }
      : null;
  const box = hover.kind === "edge" ? { ...hover.at, width: 0 } : row;

  if (box === null || (hover.kind === "edge" && relations.length === 0)) {
    return null;
  }

  const start = box.x * view.zoom + view.x;
  const after = start + box.width * view.zoom + GAP;
  const left = after + WIDTH <= size.width ? after : start - GAP - WIDTH;
  const top = box.y * view.zoom + view.y + (hover.kind === "edge" ? GAP : 0);
  const tableName = (id: string): string =>
    scene.tables.find((entry) => entry.table.id === id)?.table.name ?? id;

  return (
    <div
      role="tooltip"
      style={{ left: Math.max(GAP, left), top: Math.max(GAP, top), width: WIDTH }}
      className="pointer-events-none absolute flex animate-in flex-col gap-2 rounded-md bg-popover p-3 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 fade-in-0 [animation-delay:300ms] [animation-fill-mode:both]"
    >
      {table && column && (
        <div className="flex flex-col gap-1">
          <span className="font-medium break-all">{column.name}</span>
          <span className="font-mono text-xs break-all text-muted-foreground">
            {table.table.name}, {column.type}
          </span>
          {(badges.length > 0 || column.nullable) && (
            <span className="flex flex-wrap gap-1 pt-0.5">
              {badges.map((badge) => (
                <Badge key={badge} variant="secondary">
                  {badge === "PK" && <PrimaryKeyIcon data-icon="inline-start" />}
                  {badge === "FK" && <ForeignKeyIcon data-icon="inline-start" />}
                  {badgeLabels[badge]}
                </Badge>
              ))}
              {column.nullable && <Badge variant="outline">Nullable</Badge>}
            </span>
          )}
        </div>
      )}
      {relations.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {relations.slice(0, MAX_RELATIONS).map((relation) => (
            <DiagramRelation
              key={`${relation.table} ${relation.columns.join(" ")}`}
              relation={relation}
              tableName={tableName}
            />
          ))}
          {relations.length > MAX_RELATIONS && (
            <li className="text-xs text-muted-foreground">
              and {relations.length - MAX_RELATIONS} more
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
