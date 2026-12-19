import type { ForeignKey } from "@/bindings.gen.ts";
import { columnId, type DiagramTable } from "@/features/diagram/diagram-model.ts";
import type { Point, Rect } from "@/features/diagram/viewport.ts";

export const TABLE_WIDTH = 260;
export const HEADER_HEIGHT = 36;
export const ROW_HEIGHT = 24;
export const TABLE_PADDING = 6;
export const STUB = 24;

const CURVE_STEPS = 20;

export type SceneTable = Rect & { table: DiagramTable };

export type Anchor = Point & { side: 1 | -1 };

export type SceneEdge = {
  index: number;
  key: ForeignKey;
  from: Anchor;
  to: Anchor;
};

export type Scene = {
  tables: SceneTable[];
  edges: SceneEdge[];
};

export type Hover =
  | { kind: "table"; tableId: string; column: string | null }
  | { kind: "edge"; index: number; at: Point };

export type Highlight = {
  edges: ReadonlySet<number>;
  columns: ReadonlySet<string>;
  tables: ReadonlySet<string>;
};

export function tableHeight(columns: number): number {
  return HEADER_HEIGHT + columns * ROW_HEIGHT + (columns > 0 ? TABLE_PADDING : 0);
}

function anchorY(table: SceneTable, column: string | undefined): number {
  const index = table.table.columns.findIndex((entry) => entry.name === column);
  return index === -1
    ? table.y + HEADER_HEIGHT / 2
    : table.y + HEADER_HEIGHT + index * ROW_HEIGHT + ROW_HEIGHT / 2;
}

function sides(from: SceneTable, to: SceneTable): [1 | -1, 1 | -1] {
  if (from !== to && from.x + from.width + STUB * 2 <= to.x) {
    return [1, -1];
  }
  if (from !== to && to.x + to.width + STUB * 2 <= from.x) {
    return [-1, 1];
  }
  return [1, 1];
}

function anchor(table: SceneTable, column: string | undefined, side: 1 | -1): Anchor {
  return { x: side === 1 ? table.x + table.width : table.x, y: anchorY(table, column), side };
}

export function buildScene(
  tables: readonly DiagramTable[],
  position: (id: string) => Point | undefined,
  keys: readonly ForeignKey[],
  raisedId: string | null = null,
): Scene {
  const placed = tables.map((table) => ({
    table,
    ...(position(table.id) ?? { x: 0, y: 0 }),
    width: TABLE_WIDTH,
    height: tableHeight(table.columns.length),
  }));
  const byId = new Map(placed.map((table) => [table.table.id, table]));
  const edges = keys.flatMap((key, index) => {
    const from = byId.get(key.table);
    const to = byId.get(key.references);
    if (!from || !to) {
      return [];
    }
    const [fromSide, toSide] = sides(from, to);
    return [
      {
        index,
        key,
        from: anchor(from, key.columns[0], fromSide),
        to: anchor(to, key.referencedColumns[0], toSide),
      },
    ];
  });
  return {
    tables: placed.sort(
      (a, b) => Number(a.table.id === raisedId) - Number(b.table.id === raisedId),
    ),
    edges,
  };
}

export function sceneBounds(tables: readonly Rect[]): Rect | null {
  const [first, ...rest] = tables;
  if (!first) {
    return null;
  }
  let left = first.x;
  let top = first.y;
  let right = first.x + first.width;
  let bottom = first.y + first.height;
  for (const table of rest) {
    left = Math.min(left, table.x);
    top = Math.min(top, table.y);
    right = Math.max(right, table.x + table.width);
    bottom = Math.max(bottom, table.y + table.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The four points of the curve between the two stubs of an edge. */
export function edgeCurve({ from, to }: SceneEdge): [Point, Point, Point, Point] {
  const start = { x: from.x + from.side * STUB, y: from.y };
  const end = { x: to.x + to.side * STUB, y: to.y };
  const reach =
    from.side === to.side
      ? 40 + Math.abs(end.y - start.y) * 0.15
      : Math.max(30, Math.abs(end.x - start.x) / 2);
  return [
    start,
    { x: start.x + from.side * reach, y: start.y },
    { x: end.x + to.side * reach, y: end.y },
    end,
  ];
}

function curvePoint([a, b, c, d]: [Point, Point, Point, Point], t: number): Point {
  const u = 1 - t;
  const mix = (p: number, q: number, r: number, s: number): number =>
    u * u * u * p + 3 * u * u * t * q + 3 * u * t * t * r + t * t * t * s;
  return { x: mix(a.x, b.x, c.x, d.x), y: mix(a.y, b.y, c.y, d.y) };
}

function distanceToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t =
    length === 0
      ? 0
      : Math.min(1, Math.max(0, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

function edgeDistance(edge: SceneEdge, point: Point): number {
  const curve = edgeCurve(edge);
  const line: Point[] = [edge.from];
  for (let step = 0; step <= CURVE_STEPS; step += 1) {
    line.push(curvePoint(curve, step / CURVE_STEPS));
  }
  line.push(edge.to);
  let nearest = Infinity;
  line.forEach((start, index) => {
    const end = line[index + 1];
    if (end) {
      nearest = Math.min(nearest, distanceToSegment(point, start, end));
    }
  });
  return nearest;
}

/** What is under a point: the topmost table and its row, else the nearest edge within `reach`. */
export function hitTest(scene: Scene, point: Point, reach: number): Hover | null {
  const table = [...scene.tables]
    .reverse()
    .find(
      (entry) =>
        point.x >= entry.x &&
        point.x <= entry.x + entry.width &&
        point.y >= entry.y &&
        point.y <= entry.y + entry.height,
    );
  if (table) {
    const row = Math.floor((point.y - table.y - HEADER_HEIGHT) / ROW_HEIGHT);
    const column = point.y < table.y + HEADER_HEIGHT ? undefined : table.table.columns[row];
    return { kind: "table", tableId: table.table.id, column: column?.name ?? null };
  }
  let nearest: SceneEdge | null = null;
  let distance = reach;
  for (const edge of scene.edges) {
    const next = edgeDistance(edge, point);
    if (next <= distance) {
      nearest = edge;
      distance = next;
    }
  }
  return nearest && { kind: "edge", index: nearest.index, at: point };
}

/** Whether an edge is the hovered one, or ends at the hovered key or table header. */
export function touches(edge: SceneEdge, hover: Hover): boolean {
  if (hover.kind === "edge") {
    return edge.index === hover.index;
  }
  const { key } = edge;
  const { tableId, column } = hover;
  if (column === null) {
    return key.table === tableId || key.references === tableId;
  }
  return (
    (key.table === tableId && key.columns.includes(column)) ||
    (key.references === tableId && key.referencedColumns.includes(column))
  );
}

/** The edges a hovered line, key or table header lights up, with the columns at their ends. */
export function highlightFor(scene: Scene, hover: Hover | null): Highlight {
  const edges = hover === null ? [] : scene.edges.filter((edge) => touches(edge, hover));
  return {
    edges: new Set(edges.map((edge) => edge.index)),
    columns: new Set(
      edges.flatMap(({ key }) => [
        ...key.columns.map((column) => columnId(key.table, column)),
        ...key.referencedColumns.map((column) => columnId(key.references, column)),
      ]),
    ),
    tables: new Set(hover?.kind === "table" && hover.column === null ? [hover.tableId] : []),
  };
}
